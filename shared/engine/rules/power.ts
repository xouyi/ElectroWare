// Rule text checked against the 2026 FRC Game Manual, section 8.6 and R709:
// https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm
// The 2027 manual comes out on 2027-01-09. What the 2026 one asks of the roboRIO (R615, R703, R709) is asked of the Systemcore:
//   only legal controller in 2027   https://community.firstinspires.org/2026-systemcore-on-sale-date-update
//   battery voltage, no regulator   https://github.com/wpilibsuite/SystemcoreTesting#powering-on
//   10 A, own non-switched channel  2026 R615 for the roboRIO; no 2027 value is published (the unit draws at most 40 W)
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import { mxpHost } from '../../mxp'
import { DEFAULT_LEDS, partnerPort } from '../../project'
import type { PortRef, Project, Wire } from '../../project'
import type { Ctx, Finding, Rule } from '../validate'
import type { Nets } from '../nets'
import { wireColorName } from '../../wire'
import type { Lang, Tr } from '../../i18n'
import { runsCompressor } from './actuators'
import { controllerName, isSystemcore, onSystemcore, usbAttached } from './can'

// R622 Table 8-4: [highest protection amps, thinnest allowed AWG]; first row that covers the value wins.
const MIN_AWG: Record<'breaker' | 'fuse', [number, number][]> = {
  breaker: [[5, 22], [20, 18], [30, 14], [40, 12]],
  fuse: [[1, 26], [2, 24], [10, 22], [20, 18]],
}
/** The protection the rules ask for by load: robot controller and radio 10A (R615, R617), a VRM, PCM/PH, Servo Hub or Servo Power Module at most 20A (R621). */
export const LOAD_AMPS: Partial<Record<NonNullable<DeviceDef['role']>, number>> = { controller: 10, radio: 10, poe_injector: 10, regulator: 20, pneumatics: 20, servo_power: 20 }
/** Thinnest AWG R622 allows behind a protection of `amps`; an ATO slot is read as a breaker, an ATM slot as a fuse. */
export const minAwgFor = (type: 'ato' | 'atm', amps: number) => MIN_AWG[type === 'ato' ? 'breaker' : 'fuse'].find(([a]) => amps <= a)?.[1] ?? 12
// R624: positive red/yellow/white/brown (or black-with-stripe), negative black/blue.
const POS_COLORS = new Set(['red', 'yellow', 'white', 'brown'])
const NEG_COLORS = new Set(['black', 'blue'])
const NOT_LOADS = new Set<DeviceDef['role']>(['battery', 'main_breaker', 'pd', 'junction'])
/** Fed by a PCM/PH or a servo output, never by a PD channel: their supply is checked in rules/actuators.ts. */
const MODULE_FED = new Set<DeviceDef['role']>(['compressor', 'solenoid', 'pressure_sensor', 'servo'])
/** Parts that Table 8-3 (R621) puts on a PD breaker of their own. */
const PD_ONLY = new Set<DeviceDef['role']>(['motor_controller', 'pneumatics', 'servo_power'])

const defOf = (p: Project, id: string) => catalog[p.nodes.find(n => n.id === id)?.device ?? '']
const nameOf = (p: Project, id: string) => {
  const n = p.nodes.find(x => x.id === id)
  return n?.label ?? (n && catalog[n.device]?.name) ?? id
}
const byRole = (p: Project, role: DeviceDef['role']) => p.nodes.filter(n => catalog[n.device]?.role === role)
const same = (a: PortRef, b: PortRef) => a[0] === b[0] && a[1] === b[1]
const wireBetween = (p: Project, a: PortRef, b: PortRef): Wire | undefined =>
  p.wires.find(w => (same(w.from, a) && same(w.to, b)) || (same(w.from, b) && same(w.to, a)))
const err = (rule: string, message: string, nodeIds: string[] = [], wireIds: string[] = []): Finding =>
  ({ severity: 'error', rule, message, nodeIds: [...new Set(nodeIds)], wireIds })
const warn = (rule: string, message: string, nodeIds: string[] = []): Finding =>
  ({ severity: 'warning', rule, message, nodeIds, wireIds: [] })
// "ch07" -> "7. kanal"; a VRM output "out_12v_500ma" -> "12V/500mA çıkışı".
const channel = (g: string, L: Tr) => {
  if (!g.startsWith('out_')) {
    const n = Number(g.slice(2))
    return L(`${n}. kanal`, `channel ${n}`)
  }
  const out = g.slice(4).toUpperCase().replace('_', '/').replace('MA', 'mA')
  return L(`${out} çıkışı`, `${out} output`)
}
const isEncoder = (p: Project, id: string) => defOf(p, id)?.id === 'through_bore_encoder'
const isI2c = (d: DeviceDef) => d.ports.some(x => x.id === 'sda')
/** A sensor read by the controller's DIO or I2C pins, supplied from the same header. */
const isHeaderSensor = (d: DeviceDef | undefined) => !!d && d.category === 'sensor' && !d.role && d.ports.some(x => x.kind === 'signal')
const portName = (p: Project, r: PortRef) => `${nameOf(p, r[0])} ${defOf(p, r[0])?.ports.find(x => x.id === r[1])?.label ?? ''}`.trim()
/** Volts on a controller's sensor supply pin: 5V on a roboRIO DIO header (NI user manual, table 1), 6V on a PWM header, 3.3V on Systemcore Smart I/O and I2C. */
const railVolts = (p: Project, r: PortRef): number | undefined =>
  defOf(p, r[0])?.role !== 'controller' ? undefined : /^dio\d+_5v$/.test(r[1]) ? 5 : /^pwm\d+_6v$/.test(r[1]) ? 6 : /^(io|i2c)\d+_3v3$/.test(r[1]) ? 3.3 : undefined
const railOn = ({ project: p, nets }: Ctx, id: string, port: string) => nets.ports(nets.of([id, port])).map(r => railVolts(p, r)).find(v => v !== undefined)
/** The controller's sensor header in messages. */
const header = (p: Project) => onSystemcore(p)
  ? { name: 'Systemcore Smart I/O', plus: '+ (3.3V)', minus: '-' }
  : { name: 'roboRIO DIO', plus: '5V', minus: 'GND' }
const colorName = (c: string, L: Tr) => wireColorName(c, L('tr', 'en') as Lang).toLocaleLowerCase(L('tr', 'en'))

const battery: Rule = ({ project: p, L }) => {
  const bats = byRole(p, 'battery')
  if (!bats.length) return [err('R601', L('Akü yok: robotta tek bir 12V akü olmalı.', 'No battery: the robot needs one 12 V battery.'))]
  if (bats.length > 1) return [err('R601', L(`Robotta ${bats.length} akü var; yalnız bir tane olmalı.`, `The robot has ${bats.length} batteries; there may be only one.`), bats.map(b => b.id))]
  return []
}

const mainPath: Rule = ({ project: p, L }) => {
  const out: Finding[] = []
  const [bats, brks, pds] = [byRole(p, 'battery'), byRole(p, 'main_breaker'), byRole(p, 'pd')]
  if (brks.length !== 1) out.push(err('R609', brks.length ? L('Birden fazla ana şalter var; yalnız bir 120A ana şalter olmalı.', 'More than one main breaker; there must be exactly one 120 A main breaker.') : L('120A ana şalter yok.', 'No 120 A main breaker.'), brks.map(n => n.id)))
  if (pds.length !== 1) out.push(err('R609', pds.length ? L('Birden fazla güç dağıtım kartı (PD) var; yalnız bir tane olmalı.', 'More than one power distribution board (PD); there may be only one.') : L('Güç dağıtım kartı (PD) yok.', 'No power distribution board (PD).'), pds.map(n => n.id)))
  if (bats.length !== 1 || brks.length !== 1 || pds.length !== 1) return out
  const [bat, brk, pd] = [bats[0]!.id, brks[0]!.id, pds[0]!.id]
  // Studs swapped (battery on AUX, PD on BATT): one finding, then the gauge of those wires is still checked.
  const swapped = !wireBetween(p, [bat, 'pos'], [brk, 'batt']) && wireBetween(p, [bat, 'pos'], [brk, 'aux']) && wireBetween(p, [brk, 'batt'], [pd, 'main_pos'])
  if (swapped) out.push(err('iyi-uygulama', L(`${nameOf(p, brk)} ters bağlı: akü + kablosu BATT ucuna, ${nameOf(p, pd)} + kablosu AUX ucuna gitmeli.`, `${nameOf(p, brk)} is wired backwards: the battery + lead goes to BATT, the ${nameOf(p, pd)} + lead to AUX.`), [bat, brk, pd]))
  const [inStud, outStud] = swapped ? ['aux', 'batt'] : ['batt', 'aux']
  const legs: [PortRef, PortRef][] = [[[bat, 'pos'], [brk, inStud]], [[brk, outStud], [pd, 'main_pos']], [[bat, 'neg'], [pd, 'main_neg']]]
  for (const [a, b] of legs) {
    const text = `${portName(p, a)} → ${portName(p, b)}`
    const w = wireBetween(p, a, b)
    if (!w) out.push(err('R609', L(`${text} doğrudan tek kabloyla bağlı olmalı.`, `${text} must be connected directly by a single wire.`), [a[0], b[0]]))
    else if (w.awg > 6) out.push(err('R609', L(`${text} kablosu en az 6 AWG olmalı (şu an ${w.awg} AWG).`, `The ${text} wire must be at least 6 AWG (now ${w.awg} AWG).`), [a[0], b[0]], [w.id]))
  }
  return out
}

/** A passive PoE injector feeds a radio when its PoE end is cabled to that radio's RIO port. */
const injects = (p: Project, injector: string, radio: string) => !!wireBetween(p, [injector, 'poe'], [radio, 'rio'])

/** R610 for general loads, R615 for the controller, R616/R617 for the radio and its PoE injector. */
const supply: Rule = (ctx) => {
  const { L } = ctx
  const { project: p, nets, feeds } = ctx
  const out: Finding[] = []
  const mainNets = new Set([
    ...byRole(p, 'battery').map(n => nets.of([n.id, 'pos'])),
    ...byRole(p, 'pd').map(n => nets.of([n.id, 'main_pos'])),
  ])
  for (const n of p.nodes) {
    const def = catalog[n.device]
    const pos = def?.ports.find(x => x.kind === 'power_pos')
    if (!def || !pos || NOT_LOADS.has(def.role) || MODULE_FED.has(def.role)) continue
    const neg = def.ports.find(x => x.kind === 'power_neg')
    const systemcore = isSystemcore(def)
    const rule = def.role === 'controller' ? 'R615' : def.role === 'radio' || def.role === 'poe_injector' ? 'R617' : 'R610'
    const name = nameOf(p, n.id)
    if (mainNets.has(nets.of([n.id, pos.id]))) {
      out.push(err('R610', L(`${name} PD ana girişine ya da doğrudan aküye bağlı; yalnız PD'nin sigortalı bir kanalından beslenmeli.`, `${name} is on the PD main input or directly on the battery; it must be fed from a fused PD channel.`), [n.id]))
      continue
    }
    // A header sensor's supply is checked by `headerSensor`; anything on a DIO 5V pin by `railSupply`. The CANivore is USB-powered and V+/V-
    // are optional redundancy (CTRE CANivore User's Guide; v6 docs "V+/V- or USB power"): USB on the controller = powered.
    const vWired = p.wires.some(w => same(w.from, [n.id, pos.id]) || same(w.to, [n.id, pos.id]))
    if (isHeaderSensor(def) || (def.role !== 'controller' && railOn(ctx, n.id, pos.id) !== undefined) || (def.role === 'can_bridge' && !vWired && usbAttached(p, nets, n.id))) continue
    const mine = feeds.filter(f => f.loadNodeIds.includes(n.id))
    // R703 allows an injector as a plain data adapter: with its 12 V lead unwired it needs no supply.
    if (def.role === 'poe_injector' && !vWired) continue
    // R616: the radio may take its power from the injector alone; the injector's own feed is checked as R617.
    if (def.role === 'radio' && !vWired && byRole(p, 'poe_injector').some(i => injects(p, i.id, n.id) && feeds.some(f => f.loadNodeIds.includes(i.id)))) continue
    if (!mine.length) {
      // A load on a VRM / MPM output is unfed because that VRM / MPM is not itself on a PD channel (e.g. VRM on an MPM).
      const sub = nets.ports(nets.of([n.id, pos.id])).find(r => r[1] !== 'pos' && ['regulator', 'sub_pd'].includes(defOf(p, r[0])?.role ?? ''))?.[0]
      const hint = sub ? L(` ${nameOf(p, sub)} doğrudan PD'nin bir kanalından beslenmeli; VRM ya da MPM başka bir VRM/MPM çıkışından beslenemez.`, ` ${nameOf(p, sub)} must be fed directly from a PD channel; a VRM or MPM cannot be fed from another VRM/MPM output.`) : ''
      out.push(err(def.role === 'radio' || def.role === 'poe_injector' ? 'R616' : rule, L(`${name} PD'nin sigortalı bir kanalından beslenmiyor.${hint}`, `${name} is not fed from a fused PD channel.${hint}`), [n.id, ...(sub ? [sub] : [])]))
      continue
    }
    if (mine.length > 1) {
      out.push(err(rule, L(`${name} birden fazla PD kanalından besleniyor; tek bir kanal çifti olmalı.`, `${name} is fed from more than one PD channel; it needs exactly one channel pair.`), [n.id, ...mine.map(f => f.sourceNodeId)]))
      continue
    }
    const f = mine[0]!
    const ids = [n.id, f.sourceNodeId]
    const fromPd = defOf(p, f.sourceNodeId)?.role === 'pd'
    if (!fromPd && PD_ONLY.has(def.role)) {
      out.push(err('R621', L(`${name} ${nameOf(p, f.sourceNodeId)} çıkışından besleniyor; ${def.role === 'motor_controller' ? 'motor sürücüsü PD\'deki kendi sigortasına' : 'doğrudan PD\'nin sigortalı bir kanalına'} bağlı olmalı.`, `${name} is fed from an output of ${nameOf(p, f.sourceNodeId)}; ${def.role === 'motor_controller' ? 'a motor controller needs its own fuse on the PD' : 'it must be on a fused PD channel'}.`), ids, f.wireIds))
      continue
    }
    if (systemcore && defOf(p, f.sourceNodeId)?.role === 'regulator') {
      out.push(err(rule, L(`${name} ${nameOf(p, f.sourceNodeId)} çıkışından besleniyor; regülatör kullanma, akü gerilimini doğrudan bir PD kanalından ver (WPILib Systemcore notları).`, `${name} is fed from an output of ${nameOf(p, f.sourceNodeId)}; do not use a regulator, give it battery voltage straight from a PD channel (WPILib Systemcore notes).`), ids, f.wireIds))
      continue
    }
    // R504: the PDH's switched channel is a relay for custom circuits; the 2027 preview drops relays as actuator controls altogether.
    if (f.slot.switched && PD_ONLY.has(def.role)) {
      out.push(err('R504', L(`${name} ${nameOf(p, f.sourceNodeId)} anahtarlı kanalında (${channel(f.slot.group, L)}); bu kanal yalnız aktüatör olmayan özel devreler içindir. Anahtarsız bir kanala taşı.`, `${name} is on the switched channel of ${nameOf(p, f.sourceNodeId)} (${channel(f.slot.group, L)}), which is only for custom circuits that are not actuators. Move it to a non-switched channel.`), ids, f.wireIds))
    }
    if (neg && !p.wires.some(w => f.wireIds.includes(w.id) && (same(w.from, [n.id, neg.id]) || same(w.to, [n.id, neg.id])))) {
      out.push(err(rule, L(`${name} eksi ucu, beslendiği ${channel(f.slot.group, L)} eksi terminaline bağlı olmalı.`, `The negative lead of ${name} must go to the negative terminal of the ${channel(f.slot.group, L)} that feeds it.`), ids, f.wireIds))
    }
    if (rule === 'R610') continue
    const problems = [
      !fromPd && L(`${nameOf(p, f.sourceNodeId)} üzerinden`, `through ${nameOf(p, f.sourceNodeId)}`),
      f.slot.switched && L('anahtarlı kanalda', 'on the switched channel'),
      f.amps !== LOAD_AMPS[def.role!] && (f.amps === undefined ? L('sigorta yok', 'no fuse') : L(`şu an ${f.amps}A`, `now ${f.amps} A`)),
      // A radio and the injector feeding it are one radio circuit, not two loads.
      f.loadNodeIds.some(id => id !== n.id && !injects(p, id, n.id) && !injects(p, n.id, id)) && L('kanalda başka yük var', 'another load on the channel'),
    ].filter(Boolean)
    if (problems.length && systemcore) {
      out.push(warn(rule, L(`${name} için PD'de ayrı, anahtarsız, 10A sigortalı bir kanal kullan (${problems.join(', ')}). 2027 değeri yayınlanmadı; bu, roboRIO'nun 2026 kuralıdır (R615).`, `Give ${name} its own non-switched PD channel with a 10 A fuse (${problems.join(', ')}). The 2027 value is not published; this is the 2026 roboRIO rule (R615).`), [...new Set([...ids, ...f.loadNodeIds])]))
    } else if (problems.length) {
      out.push(err(rule, L(`${name} 10A sigortalı, anahtarsız bir kanala tek başına bağlı olmalı (${problems.join(', ')}).`, `${name} must be alone on a non-switched channel with a 10 A fuse (${problems.join(', ')}).`), [...ids, ...f.loadNodeIds], f.wireIds))
    }
  }
  return out
}

const unfused: Rule = ({ project: p, feeds, L }) => feeds.filter(f => f.amps === undefined).map(f =>
  err('iyi-uygulama', L(`${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)} kablolu ama sigortası takılı değil.`, `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)} is wired but has no fuse installed.`), [f.sourceNodeId, ...f.loadNodeIds], f.wireIds))

const fuseRating: Rule = ({ project: p, feeds, L }) => [...byRole(p, 'pd'), ...byRole(p, 'sub_pd')].flatMap(n => (catalog[n.device]!.slots ?? []).flatMap((s) => {
  const amps = n.slots?.[s.id]
  if (amps === undefined || amps <= s.maxAmps) return []
  // R620: a PDH takes one ATM fuse of up to 20A, for a single PCM or PH.
  const loads = feeds.find(f => f.sourceNodeId === n.id && f.slot.id === s.id)?.loadNodeIds ?? []
  const bigger = catalog[n.device]!.slots!.filter(x => x.type === 'atm' && (n.slots?.[x.id] ?? 0) > x.maxAmps)
  if (catalog[n.device]!.role === 'pd' && s.type === 'atm' && amps <= 20 && bigger.length === 1 && loads.length === 1 && defOf(p, loads[0]!)?.role === 'pneumatics') return []
  // R619: PD breakers 40A or lower; R620: PDH ATM fuses 15A or lower. MPM channels: REV's 15A rating, not a manual rule.
  const rule = catalog[n.device]!.role !== 'pd' ? 'iyi-uygulama' : s.type === 'ato' ? 'R619' : 'R620'
  return [err(rule, L(`${nameOf(p, n.id)} ${channel(s.group, L)} en çok ${s.maxAmps}A olabilir (şu an ${amps}A).`, `${nameOf(p, n.id)} ${channel(s.group, L)} takes at most ${s.maxAmps} A (now ${amps} A).`), [n.id])]
}))

const onePerTerminal: Rule = ({ project: p, L }) => byRole(p, 'pd').flatMap(n => catalog[n.device]!.ports.flatMap((port) => {
  const ws = p.wires.filter(w => same(w.from, [n.id, port.id]) || same(w.to, [n.id, port.id]))
  return ws.length > 1
    ? [err('R618', L(`${nameOf(p, n.id)} ${port.label} terminalinde ${ws.length} kablo var; terminal başına tek kablo olur, gerekirse WAGO ile birleştirin.`, `${nameOf(p, n.id)} terminal ${port.label} has ${ws.length} wires; one wire per terminal, join them with a WAGO if needed.`), [n.id], ws.map(w => w.id))]
    : []
}))

const oneController: Rule = ({ project: p, feeds, L }) => feeds.flatMap((f) => {
  const mcs = f.loadNodeIds.filter(id => defOf(p, id)?.role === 'motor_controller')
  return mcs.length && f.loadNodeIds.length > 1
    ? [err('R621', L(`${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)}: motor sürücüsü kendi sigortasında tek başına olmalı (${f.loadNodeIds.map(id => nameOf(p, id)).join(', ')}).`, `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)}: a motor controller must be alone on its fuse (${f.loadNodeIds.map(id => nameOf(p, id)).join(', ')}).`), [f.sourceNodeId, ...f.loadNodeIds], f.wireIds)]
    : []
})

const wireGauge: Rule = ({ project: p, feeds, L }) => feeds.flatMap((f) => {
  if (f.amps === undefined) return []
  // shortcut: ATO slots are read as breakers and ATM slots as fuses; a slot does not record which part is installed.
  // R622 Table 8-4: VRM 2A circuits 24 AWG; VRM 500mA outputs are SIGNAL LEVEL, 28 AWG.
  const min = defOf(p, f.sourceNodeId)?.role === 'regulator' ? (f.amps >= 2 ? 24 : 28)
    : minAwgFor(f.slot.type, f.amps)
  // R622 exempts leads that come with a device behind the smallest protection: the Systemcore's Micro-Fit+ lead is 20 AWG.
  const supplied = (w: Wire) => w.awg <= 20 && f.amps! <= 10 && [w.from, w.to].some(r => isSystemcore(defOf(p, r[0])))
  return p.wires.filter(w => f.wireIds.includes(w.id) && w.awg > min && !supplied(w)).map(w =>
    err('R622', L(`${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)} ${f.amps}A: kablo en az ${min} AWG olmalı (şu an ${w.awg} AWG).`, `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)} ${f.amps} A: wire must be at least ${min} AWG (now ${w.awg} AWG).`), [f.sourceNodeId, ...f.loadNodeIds], [w.id]))
})

/** Polarity of each net from the power ports on it. */
const polarity = ({ project: p, nets }: Ctx, w: Wire) => {
  const kinds = nets.ports(nets.of(w.from)).map(r => defOf(p, r[0])?.ports.find(x => x.id === r[1])?.kind)
  return { pos: kinds.includes('power_pos'), neg: kinds.includes('power_neg') }
}

const wireColor: Rule = (ctx) => ctx.project.wires.flatMap((w) => {
  const { pos, neg } = polarity(ctx, w)
  const ends = [w.from[0], w.to[0]]
  if (pos && !neg && !POS_COLORS.has(w.color)) return [err('R624', ctx.L(`Artı hattaki kablo kırmızı, sarı, beyaz ya da kahverengi olmalı (şu an ${colorName(w.color, ctx.L)}).`, `A positive wire must be red, yellow, white or brown (now ${colorName(w.color, ctx.L)}).`), ends, [w.id])]
  if (neg && !pos && !NEG_COLORS.has(w.color)) return [err('R624', ctx.L(`Eksi hattaki kablo siyah ya da mavi olmalı (şu an ${colorName(w.color, ctx.L)}).`, `A negative wire must be black or blue (now ${colorName(w.color, ctx.L)}).`), ends, [w.id])]
  return []
})

const reversed: Rule = (ctx) => {
  const { L } = ctx
  const seen = new Set<number>()
  // A reversed pair mixes both of its nets, and the parts on it sit on both: mixed nets sharing a part are one finding.
  const groups: { nodeIds: Set<string>; wireIds: string[] }[] = []
  for (const w of ctx.project.wires) {
    const net = ctx.nets.of(w.from)
    const { pos, neg } = polarity(ctx, w)
    if (seen.has(net) || !pos || !neg) continue
    seen.add(net)
    const g = { nodeIds: new Set(ctx.nets.ports(net).map(r => r[0])), wireIds: ctx.project.wires.filter(x => ctx.nets.of(x.from) === net).map(x => x.id) }
    for (const o of groups.filter(o => [...o.nodeIds].some(id => g.nodeIds.has(id)))) {
      o.nodeIds.forEach(id => g.nodeIds.add(id))
      g.wireIds.unshift(...o.wireIds)
      groups.splice(groups.indexOf(o), 1)
    }
    groups.push(g)
  }
  return groups.map(({ nodeIds, wireIds }) => err('iyi-uygulama',
    L(`Artı ve eksi aynı hatta: kutup ters ya da kısa devre (${[...nodeIds].map(id => nameOf(ctx.project, id)).join(', ')}).`, `Positive and negative on the same net: reversed polarity or a short (${[...nodeIds].map(id => nameOf(ctx.project, id)).join(', ')}).`), [...nodeIds], wireIds))
}

const signalLight: Rule = ({ project: p, nets, L }) => {
  const rsls = byRole(p, 'rsl'), rios = byRole(p, 'controller')
  const ctl = controllerName(p)
  const [plus, minus] = onSystemcore(p) ? ['+', '-'] : ['S', 'GND']
  if (!rsls.length) return [err('R709', L(`RSL (robot sinyal lambası) yok; en az bir RSL ${ctl} RSL portuna bağlı olmalı.`, `No RSL (robot signal light); at least one RSL must be connected to the ${ctl} RSL port.`))]
  const out: Finding[] = []
  if (rsls.length > 2) out.push(err('R709', L(`Robotta ${rsls.length} RSL var; en çok iki olabilir.`, `The robot has ${rsls.length} RSLs; there may be at most two.`), rsls.map(n => n.id)))
  const joined = (a: PortRef, b: PortRef) => nets.of(a) === nets.of(b)
  const rioIds = rios.map(r => r.id)
  for (const l of rsls) {
    const name = nameOf(p, l.id)
    const e = (message: string) => out.push(err('R709', `${name}: ${message}`, [l.id, ...rioIds]))
    // WPILib: roboRIO S (Systemcore +) to Lb, GND (-) to N, La and Lb jumpered; with the jumper S on La is the same terminal.
    if (!rios.some(r => joined([r.id, 'rsl_s'], [l.id, 'lb']) || joined([r.id, 'rsl_s'], [l.id, 'la']))) {
      e(L(`${ctl} RSL portunun ${plus} ucunu RSL'nin Lb ucuna bağla.`, `connect ${plus} of the ${ctl} RSL port to Lb on the RSL.`))
    }
    if (!rios.some(r => joined([r.id, 'rsl_gnd'], [l.id, 'n']))) e(L(`${ctl} RSL portunun ${minus} ucunu RSL'nin N (orta) ucuna bağla.`, `connect ${minus} of the ${ctl} RSL port to N (middle) on the RSL.`))
    if (!joined([l.id, 'la'], [l.id, 'lb'])) e(L('La ile Lb arasına kısa bir köprü kablosu tak; R709 lambanın sabit yanması için bu köprüyü ister.', 'put a short jumper between La and Lb; R709 needs it for the light to stay solid.'))
    const others = [...new Set(['la', 'n', 'lb'].flatMap(x => nets.ports(nets.of([l.id, x])))
      .filter(r => r[0] !== l.id && !(rioIds.includes(r[0]) && /^rsl_/.test(r[1])) && defOf(p, r[0])?.role !== 'junction').map(r => r[0]))]
    if (others.length) e(L(`yalnız ${ctl} RSL portundan (${plus} ve ${minus}) beslenir; ${others.map(id => nameOf(p, id)).join(', ')} bağlantısını kaldır.`, `is powered only from the ${ctl} RSL port (${plus} and ${minus}); remove the connection to ${others.map(id => nameOf(p, id)).join(', ')}.`))
  }
  return out
}

/**
 * Each phase of a brushless motor reaches the same-named phase of one controller. Crossed phases on a sensored
 * brushless motor make it stall or run rough; REV and CTRE wire A-A, B-B, C-C. A brushed motor (two leads) goes to two
 * of the outputs the controller allows for it; swapping them only reverses the direction.
 */
const motorPairs: Rule = ({ project: p, nets, L }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  const other = def?.role === 'motor' ? 'motor_controller' : def?.role === 'motor_controller' && !def.integratedMotor ? 'motor' : undefined
  if (!def || !other) return []
  const name = nameOf(p, n.id)
  // A brushed motor has two leads and no phase order: which two outputs of a three-phase controller it takes is checked below.
  const phases = def.ports.filter(x => x.kind === 'motor_phase')
  const reach = phases.map(x => ({ phase: x, at: nets.ports(nets.of([n.id, x.id])).filter(r => defOf(p, r[0])?.role === other) }))
  const peers = [...new Set(reach.flatMap(x => x.at.map(r => r[0])))]
  if (!peers.length) return [warn('iyi-uygulama', other === 'motor' ? L(`${name} sürücüsüne motor bağlı değil.`, `No motor is connected to ${name}.`) : L(`${name} motoru bir sürücüye bağlı değil.`, `Motor ${name} is not connected to a controller.`), [n.id])]
  const e = (message: string) => [err('iyi-uygulama', message, [n.id, ...peers])]
  if (other === 'motor') return peers.length > 1 ? e(L(`${name} sürücüsüne birden fazla motor bağlı (${peers.map(id => nameOf(p, id)).join(', ')}); her sürücü tek bir motor sürer.`, `More than one motor is connected to ${name} (${peers.map(id => nameOf(p, id)).join(', ')}); each controller drives a single motor.`)) : []
  const driver = defOf(p, peers[0]!)!
  if (driver.brushed && !def.brushed) return e(L(`${nameOf(p, peers[0]!)} yalnız fırçalı motor sürer; ${name} fırçasız bir motor.`, `${nameOf(p, peers[0]!)} drives brushed motors only; ${name} is brushless.`))
  if (def.brushed) {
    const at = reach.map(x => x.at.map(r => r[1]))
    if (peers.length > 1 || at.some(x => !x.length)) return e(L(`${name} motorunun M+ ve M− uçlarının ikisi de aynı sürücüye bağlı olmalı.`, `Both leads of motor ${name}, M+ and M−, must go to the same controller.`))
    // REV: "Brushed motors must be connected to the A and B wires"; a Talon FXS takes any two outputs (set in software).
    const outs = driver.brushed ? undefined : driver.brushedOutputs
    if (!driver.brushed && !outs) return e(L(`${name} fırçalı bir motor; ${nameOf(p, peers[0]!)} onu süremez. SPARK MAX ya da Talon FXS kullan.`, `${name} is a brushed motor; ${nameOf(p, peers[0]!)} cannot drive it. Use a SPARK MAX or a Talon FXS.`))
    return outs && at.flat().some(o => !outs.includes(o))
      ? e(L(`${name} fırçalı bir motor; ${nameOf(p, peers[0]!)} üzerinde A ve B uçlarına bağlanmalı, C boş kalmalı.`, `${name} is a brushed motor; on ${nameOf(p, peers[0]!)} it goes to A and B, and C stays empty.`))
      : []
  }
  if (peers.length > 1) return e(L(`${name} motorunun fazları farklı sürücülere gidiyor (${peers.map(id => nameOf(p, id)).join(', ')}); üç faz da tek bir sürücüye bağlı olmalı.`, `The phases of motor ${name} go to different controllers (${peers.map(id => nameOf(p, id)).join(', ')}); all three must go to one controller.`))
  const loose = reach.filter(x => !x.at.length).map(x => x.phase.id.toUpperCase())
  if (loose.length) return e(L(`${name} motorunun ${loose.join(', ')} fazı sürücüye bağlı değil; üç faz da aynı sürücüye bağlı olmalı.`, `Phase ${loose.join(', ')} of motor ${name} is not connected to the controller; all three phases must go to the same controller.`))
  const crossed = reach.filter(x => x.at.some(r => r[1] !== x.phase.id))
  if (crossed.length) {
    const pairs = crossed.map(x => `${x.phase.id.toUpperCase()} → ${x.at.map(r => r[1].toUpperCase()).join('/')}`).join(', ')
    return e(L(`${name} motorunun fazları sürücüde çapraz bağlı (${pairs}); her faz sürücünün aynı adlı ucuna (A → A, B → B, C → C) gitmeli.`, `The phases of motor ${name} are crossed at the controller (${pairs}); each phase must go to the terminal of the same name (A → A, B → B, C → C).`))
  }
  return []
})

/** R621 Table 8-3: an additional (non-radio) VRM is protected by up to 20A, at most 3 VRMs/PCMs/PHs per breaker, nothing else on it. */
const regulatorBreaker: Rule = ({ project: p, nets, feeds, L }) => feeds.flatMap((f) => {
  if (defOf(p, f.sourceNodeId)?.role !== 'pd') return []
  const vrms = f.loadNodeIds.filter(id => defOf(p, id)?.role === 'regulator')
  if (!vrms.length) return []
  // A PCM/PH that runs no compressor counts with the VRMs (Table 8-3, one row).
  const quiet = f.loadNodeIds.filter(id => defOf(p, id)?.role === 'pneumatics' && !runsCompressor(p, nets, id))
  const row = vrms.length + quiet.length
  const problems = [
    f.amps !== undefined && f.amps > LOAD_AMPS.regulator! && L(`şu an ${f.amps}A, en çok ${LOAD_AMPS.regulator}A`, `now ${f.amps} A, at most ${LOAD_AMPS.regulator} A`),
    row > 3 && (quiet.length ? L(`${row} VRM/PCM/PH, en çok 3`, `${row} VRMs/PCMs/PHs, at most 3`) : L(`${row} VRM, en çok 3`, `${row} VRMs, at most 3`)),
    row < f.loadNodeIds.length && L('kanalda VRM dışında yük var', 'a load other than a VRM on the channel'),
  ].filter(Boolean)
  return problems.length
    ? [err('R621', L(`${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)}: VRM kanalı kurala uymuyor (${problems.join(', ')}).`, `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)}: the VRM channel breaks the rule (${problems.join(', ')}).`), [f.sourceNodeId, ...f.loadNodeIds], f.wireIds)]
    : []
})

/** Wires per terminal beyond the port's `maxWires` (PD terminals are R618's). */
const capacity: Rule = ({ project: p, L }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  if (!def || def.role === 'pd') return []
  return def.ports.flatMap((port) => {
    const ws = p.wires.filter(w => same(w.from, [n.id, port.id]) || same(w.to, [n.id, port.id]))
    const max = port.maxWires ?? 1
    return ws.length > max
      ? [err('iyi-uygulama', L(`${nameOf(p, n.id)} ${port.label} terminalinde ${ws.length} kablo var; bu terminale en fazla ${max} kablo girer.`, `${nameOf(p, n.id)} terminal ${port.label} has ${ws.length} wires; it takes at most ${max}.`), [n.id], ws.map(w => w.id))]
      : []
  })
})

/**
 * A DIO or I2C sensor needs its signal leads and a supply: every + and GND lead on the supply and ground pins of a
 * controller header (any channel) or on a regulator output; a two-wire switch needs its ground only. A + on a voltage
 * the part does not take is the `voltage` rule's finding.
 */
const headerSensor: Rule = ({ project: p, nets, L }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  if (!isHeaderSensor(def)) return []
  const name = nameOf(p, n.id)
  const at = header(p)
  const i2c = isI2c(def!)
  const reached = (port: string) => nets.ports(nets.of([n.id, port])).filter(r => r[0] !== n.id)
  const grounded = (port: string) => reached(port).some(r => defOf(p, r[0])?.ports.find(x => x.id === r[1])?.kind === 'power_neg')
  const out: Finding[] = []
  const fail = (tr: string, en: string) => out.push(err('iyi-uygulama', L(tr, en), [n.id]))
  if (i2c) {
    for (const s of ['scl', 'sda']) {
      const S = s.toUpperCase()
      if (!reached(s).some(r => defOf(p, r[0])?.role === 'controller' && new RegExp(`^i2c\\d+_${s}$`).test(r[1]))) {
        fail(`${name} ${S} ucunu ${controllerName(p)} I2C portunun ${S} pinine bağla.`, `Connect ${S} of ${name} to the ${S} pin of the ${controllerName(p)} I2C port.`)
      }
    }
  } else if (!def!.ports.some(x => x.kind === 'signal' && p.wires.some(w => same(w.from, [n.id, x.id]) || same(w.to, [n.id, x.id])))) {
    const leads = isEncoder(p, n.id) ? ['ABS', 'ENC A'] : def!.ports.filter(x => x.kind === 'signal').map(x => x.label)
    return [warn('iyi-uygulama', L(`${name} sinyal ucu bağlı değil; ${leads.join(' ya da ')} ucunu bir ${at.name} S pinine bağla.`, `The signal lead of ${name} is not connected; connect ${leads.join(' or ')} to a ${at.name} S pin.`), [n.id])]
  }
  const rail = i2c ? { name: `${controllerName(p)} I2C`, plus: '3.3V', minus: 'GND' } : at
  const supplies = def!.ports.filter(x => x.kind === 'power_pos')
  for (const pos of supplies) {
    const neg = def!.ports.find(x => x.id === partnerPort(def!, pos.id))!
    const volts = reached(pos.id).map(r => sourceVolts(p, r)).filter(v => v !== undefined)
    if (volts.includes(12) || (volts.length && grounded(neg.id))) continue
    fail(`${name} beslemesi yok: ${pos.label} ucunu ${rail.name} başlığındaki ${rail.plus} pinine, ${neg.label} ucunu aynı başlığın ${rail.minus} pinine bağla.`,
      `${name} has no supply: connect ${pos.label} to the ${rail.plus} pin of a ${rail.name} header and ${neg.label} to the ${rail.minus} pin of the same header.`)
  }
  if (!supplies.length) {
    for (const gnd of def!.ports.filter(x => x.kind === 'power_neg' && !grounded(x.id))) {
      fail(`${name} ${gnd.label} ucunu ${at.name} başlığındaki ${at.minus} pinine bağla.`, `Connect ${gnd.label} of ${name} to the ${at.minus} pin of a ${at.name} header.`)
    }
  }
  return out
})

/**
 * Systemcore reads a quadrature encoder only on ports 0/1, 2/3 or 4/5, channel A on the lower one:
 * https://docs.wpilib.org/en/latest/docs/hardware/sensors/encoders-hardware.html
 */
const quadPair: Rule = ({ project: p, nets, L }) => p.nodes.filter(n => isEncoder(p, n.id)).flatMap((n) => {
  const io = (port: string) => nets.ports(nets.of([n.id, port])).find(r => /^io\d$/.test(r[1]) && defOf(p, r[0])?.role === 'controller')
  const a = io('enc_a'), b = io('enc_b')
  if (!a || !b) return []
  const [i, j] = [Number(a[1].slice(2)), Number(b[1].slice(2))]
  return i % 2 === 0 && j === i + 1
    ? []
    : [err('iyi-uygulama', L(`${nameOf(p, n.id)} ENC A ve ENC B, IO${i} ve IO${j} portlarında; Systemcore dörtlü (quadrature) enkoderi yalnız 0/1, 2/3 ya da 4/5 çiftinde okur, A küçük numaralı portta olmalı.`, `ENC A and ENC B of ${nameOf(p, n.id)} are on IO${i} and IO${j}; Systemcore reads a quadrature encoder only on the pairs 0/1, 2/3 or 4/5, with A on the lower port.`), [n.id, a[0]])]
})

/** A controller's sensor supply pin feeds only low-current sensors; a device that cannot run on its voltage is the `voltage` rule's finding. */
const railSupply: Rule = ctx => ctx.project.nodes.flatMap((n) => {
  const def = catalog[n.device]
  const pos = def?.ports.find(x => x.kind === 'power_pos')
  if (!def || !pos || NOT_LOADS.has(def.role) || MODULE_FED.has(def.role) || def.role === 'controller') return []
  const volts = railOn(ctx, n.id, pos.id)
  if (volts === undefined || def.headerPower) return []
  const at = header(ctx.project)
  const [min, max] = def.supply ?? [12, 12]
  return min <= volts && (max > 5.5 || def.category !== 'sensor')
    ? [err('iyi-uygulama', ctx.L(`${nameOf(ctx.project, n.id)} ${at.name} ${at.plus} pininden beslenemez; bu pin yalnız düşük akımlı sensörler içindir. PD'nin sigortalı bir kanalından ya da uygun bir regülatör çıkışından besle.`, `${nameOf(ctx.project, n.id)} cannot be powered from a ${at.name} ${at.plus} pin; that pin is only for low-current sensors. Feed it from a fused PD channel or a suitable regulator output.`), [n.id])]
    : []
})

/** Voltage a source terminal puts on its net: a part's `outputs` per group, every other supply terminal the 12V system. */
const sourceVolts = (p: Project, r: PortRef): number | undefined => {
  const def = defOf(p, r[0])
  const role = def?.role
  if (def?.outputs) {
    const port = def.ports.find(x => x.id === r[1])
    return port?.kind === 'power_pos' ? def.outputs.find(o => o.group === port.group)?.volts : undefined
  }
  if (role === 'controller') return railVolts(p, r)
  if (role === 'pd' || role === 'sub_pd') return /^(ch\d+|main)_pos$/.test(r[1]) ? 12 : undefined
  return role === 'battery' && r[1] === 'pos' ? 12 : role === 'main_breaker' ? 12 : undefined
}

/** A device's positive supply pin reaches a voltage it does not accept (default: the 12V system voltage only). */
const voltage: Rule = ({ project: p, nets, L }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  if (!def || NOT_LOADS.has(def.role)) return []
  // A header sensor may have two supply leads (break beam emitter and receiver); elsewhere later + pins are outputs.
  const inputs = def.ports.filter(x => x.kind === 'power_pos').slice(0, isHeaderSensor(def) ? undefined : 1)
  const [min, max] = def.supply ?? [12, 12]
  return inputs.flatMap((pos) => {
    const bad = [...new Set(nets.ports(nets.of([n.id, pos.id])).map(r => sourceVolts(p, r)))]
      .filter((v): v is number => v !== undefined && (v < min || v > max))
    if (!bad.length) return []
    const v = (x: number) => String(x).replace('.', L(',', '.'))
    const accepts = min === max ? `${v(min)}V` : `${v(min)}–${v(max)}V`
    return [err('iyi-uygulama', L(`${nameOf(p, n.id)} ${accepts} ile çalışır ama ${pos.label} ucu ${bad.map(v).join('V ve ')}V beslemeye bağlı; uygun gerilimli bir çıkıştan beslenmeli.`, `${nameOf(p, n.id)} runs on ${accepts} but its ${pos.label} pin is on a ${bad.map(v).join(' V and ')} V supply; feed it from an output with a suitable voltage.`), [n.id])]
  })
})

/** A USB camera is powered and read over its USB lead, so it needs a coprocessor or controller USB port. */
const usbCamera: Rule = ({ project: p, nets, L }) => p.nodes
  .filter(n => defOf(p, n.id)?.role === 'usb_camera' && !usbAttached(p, nets, n.id, ['controller', 'coprocessor']))
  .map(n => warn('iyi-uygulama', L(`${nameOf(p, n.id)} USB ucu bağlı değil; kamerayı bir koprosesörün ya da ${controllerName(p)} USB portuna tak.`, `The USB lead of ${nameOf(p, n.id)} is not connected; plug the camera into a USB port of a coprocessor or the ${controllerName(p)}.`), [n.id]))

/** A navX2 is powered and read through the roboRIO's MXP port (plugged onto it, or on an extension cable) or over USB. */
const mxpBoard: Rule = ({ project: p, nets, L }) => p.nodes
  .filter(n => defOf(p, n.id)?.role === 'mxp_board' && !mxpHost(p, n.id) && !usbAttached(p, nets, n.id, ['controller', 'coprocessor'])
    && !nets.ports(nets.of([n.id, 'mxp'])).some(r => r[1] === 'mxp' && defOf(p, r[0])?.role === 'controller'))
  .map(n => warn('iyi-uygulama', onSystemcore(p)
    ? L(`${nameOf(p, n.id)} bağlı değil. Systemcore'da MXP portu yok; geriye USB kalıyor, ama Studica'nın 2027 belgeleri yalnız navX3'ü anlatıyor.`, `${nameOf(p, n.id)} is not connected. Systemcore has no MXP port; that leaves USB, but Studica's 2027 docs cover only the navX3.`)
    : L(`${nameOf(p, n.id)} bağlı değil; roboRIO'nun üstüne, MXP portuna yerleştir ya da MXP uzatma kablosu veya USB ile bağla.`, `${nameOf(p, n.id)} is not connected; place it on the roboRIO MXP port, or connect it with an MXP extension cable or USB.`), [n.id]))

/** An LED strip's data lead comes from a controller PWM (Systemcore: Smart I/O) signal pin or a CANdle's DOUT. */
export const ledDriven = (p: Project, nets: Nets, id: string) =>
  nets.ports(nets.of([id, 'din'])).some(r => (defOf(p, r[0])?.role === 'controller' && /^(pwm|io)\d+$/.test(r[1])) || (defOf(p, r[0])?.id === 'candle' && r[1] === 'dout'))

const ledData: Rule = ({ project: p, nets, L }) => p.nodes.filter(n => n.device === 'led_strip').flatMap((n) => {
  return ledDriven(p, nets, n.id)
    ? []
    : [warn('iyi-uygulama', L(`${nameOf(p, n.id)} veri ucu (DIN) sürülmüyor; bir ${onSystemcore(p) ? 'Systemcore Smart I/O' : 'roboRIO PWM'} sinyal pinine ya da CANdle DOUT ucuna bağla.`, `The data lead (DIN) of ${nameOf(p, n.id)} is not driven; connect it to a ${onSystemcore(p) ? 'Systemcore Smart I/O' : 'roboRIO PWM'} signal pin or to CANdle DOUT.`), [n.id])]
})

/** Amps one WS2812B LED draws at full white (Adafruit NeoPixel Uberguide, "Powering NeoPixels"). */
export const LED_AMPS = 0.06

/** The strips on one supply output, at full white, against what that output can give. */
const ledCurrent: Rule = ({ project: p, feeds, L }) => feeds.flatMap((f) => {
  const strips = f.loadNodeIds.map(id => p.nodes.find(n => n.id === id)!).filter(n => n.device === 'led_strip')
  const leds = strips.reduce((s, n) => s + (n.leds ?? DEFAULT_LEDS), 0)
  const amps = Math.round(leds * LED_AMPS * 10) / 10
  if (f.amps === undefined || amps <= f.amps) return []
  const a = (x: number) => String(x).replace('.', L(',', '.'))
  const names = strips.map(n => nameOf(p, n.id)).join(', ')
  return [warn('iyi-uygulama', L(`${names}: ${leds} LED tam beyazda yaklaşık ${a(amps)}A çeker (LED başına 60mA) ama ${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)} en çok ${a(f.amps)}A verir. Şeridi kısalt, parlaklığı kodda sınırla ya da daha güçlü bir 5V kaynağı kullan.`, `${names}: ${leds} LEDs draw about ${a(amps)} A at full white (60 mA each) but ${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group, L)} gives at most ${a(f.amps)} A. Shorten the strip, cap the brightness in code or use a stronger 5 V supply.`), [...strips.map(n => n.id), f.sourceNodeId])]
})

/** A motor with a sensor cable (Minion) is commutated by it: the cable goes to the controller that drives the phases. */
const motorSensor: Rule = ({ project: p, nets, L }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  if (def?.role !== 'motor' || !def.ports.some(x => x.id === 'jst')) return []
  const driver = def.ports.filter(x => x.kind === 'motor_phase').flatMap(x => nets.ports(nets.of([n.id, x.id])))
    .find(r => defOf(p, r[0])?.role === 'motor_controller')?.[0]
  if (!driver) return []
  const name = nameOf(p, n.id)
  if (!defOf(p, driver)!.ports.some(x => x.id === 'jst')) {
    return [err('iyi-uygulama', L(`${name} Talon FXS ile sürülür; ${nameOf(p, driver)} üzerinde sensör kablosu için JST portu yok.`, `${name} is driven by a Talon FXS; ${nameOf(p, driver)} has no JST port for its sensor cable.`), [n.id, driver])]
  }
  return nets.of([n.id, 'jst']) === nets.of([driver, 'jst'])
    ? []
    : [err('iyi-uygulama', L(`${name} sensör kablosunu (JST) fazların bağlı olduğu ${nameOf(p, driver)} sürücüsüne tak.`, `Plug the sensor cable (JST) of ${name} into ${nameOf(p, driver)}, the controller its phases are on.`), [n.id, driver])]
})

/** REV MPM: 40A for the whole device, whatever the per-channel fuses add up to. */
const mpmTotal: Rule = ({ project: p, L }) => byRole(p, 'sub_pd').flatMap((n) => {
  const sum = Object.values(n.slots ?? {}).reduce((a, b) => a + b, 0)
  return sum > 40
    ? [warn('iyi-uygulama', L(`${nameOf(p, n.id)} toplam en çok 40A taşır; takılı sigortaların toplamı ${sum}A.`, `${nameOf(p, n.id)} carries at most 40 A in total; the installed fuses add up to ${sum} A.`), [n.id])]
    : []
})

/** R701 exactly one controller runs the robot (which one a season allows: `seasonLegality`); R702 the radio is the only way to talk to it. */
const controlSystem: Rule = ({ project: p, L }) => [
  ...(byRole(p, 'controller').length > 1 ? [err('R701', L(`Robotta ${byRole(p, 'controller').length} ana kontrolcü var; robotu tek bir kontrolcü yönetir.`, `The robot has ${byRole(p, 'controller').length} main controllers; exactly one controls the robot.`), byRole(p, 'controller').map(n => n.id))] : []),
  ...(byRole(p, 'controller').length ? [] : [err('R701', L(`${controllerName(p)} yok: robot tek bir ${controllerName(p)} ile kontrol edilmeli.`, `No ${controllerName(p)}: the robot is controlled by exactly one ${controllerName(p)}.`))]),
  ...(byRole(p, 'radio').length > 1 ? [err('R702', L(`Robotta ${byRole(p, 'radio').length} radyo var; yalnız bir tane olmalı.`, `The robot has ${byRole(p, 'radio').length} radios; there may be only one.`), byRole(p, 'radio').map(n => n.id))] : []),
  ...(byRole(p, 'radio').length ? [] : [err('R702', L('Radyo yok: robotla iletişim yalnız belirtilen radyo (VH-109) üzerinden olur.', 'No radio: the robot may only communicate through the specified radio (VH-109).'))]),
]

/**
 * R703: the controller Ethernet goes straight to the radio RIO port. Every other Ethernet device must reach a radio port
 * over Ethernet wires, directly or through a switch (whose ports are one net).
 */
const ethernet: Rule = ({ project: p, nets, L }) => {
  const radios = byRole(p, 'radio')
  const injectors = byRole(p, 'poe_injector')
  // The same port is printed RIO on the first radio and ROBOT on the V2.
  const rio = [...new Set(radios.map(r => defOf(p, r.id)!.ports.find(x => x.id === 'rio')!.label))].join('/') || 'RIO'
  // Passive PoE damages whatever is not made for it (REV injector cable docs, Vivid-Hosting wiring guide).
  const misplugged = injectors.flatMap((i) => {
    const bad = p.wires.filter(w => [[w.from, w.to], [w.to, w.from]].some(([a, b]) =>
      same(a!, [i.id, 'poe']) && !(b![1] === 'rio' && defOf(p, b![0])?.role === 'radio')))
    return bad.map(w => err('iyi-uygulama', L(`${nameOf(p, i.id)} PoE OUT fişi yalnız radyonun ${rio} portuna takılır; başka bir port ya da cihaz 12V'tan zarar görebilir.`, `The PoE OUT plug of ${nameOf(p, i.id)} goes only into the radio ${rio} port; the 12 V on it can damage any other port or device.`), [w.from[0], w.to[0]], [w.id]))
  })
  if (!radios.length) return misplugged
  return [...misplugged, ...p.nodes.flatMap((n) => {
    const def = catalog[n.device]
    const eth = def?.ports.filter(x => x.kind === 'ethernet') ?? []
    if (!def || !eth.length || def.role === 'radio' || def.role === 'poe_injector') return []
    const name = nameOf(p, n.id)
    // The radio port the part's own cable reaches, directly or (RIO only) through a PoE injector (R703).
    const radioPort = () => ['rio', 'aux1', 'aux2'].find(x => radios.some(r => eth.some(q => wireBetween(p, [n.id, q.id], [r.id, x])
      || (x === 'rio' && injectors.some(i => wireBetween(p, [n.id, q.id], [i.id, 'data']) && injects(p, i.id, r.id))))))
    if (isSystemcore(def)) {
      const to = radioPort()
      if (to === 'rio') return []
      return to
        ? [warn('R703', L(`${name} Ethernet ucu radyonun AUX portunda; ${rio} portunu kullan. 2026'da AUX yalnız v1.0 radyoda serbestti (R703), 2027 kuralı yayınlanmadı.`, `The Ethernet port of ${name} is on a radio AUX port; use the ${rio} port. In 2026 AUX was allowed only on a v1.0 radio (R703); the 2027 rule is not published.`), [n.id, ...radios.map(r => r.id)])]
        : [err('R703', L(`${name} Ethernet ucu radyonun ${rio} portuna doğrudan bir Ethernet kablosuyla ya da pasif PoE enjektörü üzerinden bağlı olmalı.`, `The Ethernet port of ${name} must be connected to the radio ${rio} port, directly with one Ethernet cable or through a passive PoE injector.`), [n.id, ...radios.map(r => r.id)])]
    }
    if (def.role === 'controller') {
      return radioPort() === 'rio'
        ? []
        : [err('R703', L(`${name} Ethernet ucu radyonun ${rio} portuna doğrudan bir Ethernet kablosuyla ya da pasif PoE enjektörü üzerinden bağlı olmalı.`, `The Ethernet port of ${name} must be connected to the radio ${rio} port, directly with one Ethernet cable or through a passive PoE injector.`), [n.id, ...radios.map(r => r.id)])]
    }
    const reaches = eth.some(x => nets.ports(nets.of([n.id, x.id])).some(r => defOf(p, r[0])?.role === 'radio'))
    return reaches
      ? []
      : [err('iyi-uygulama', L(`${name} radyoya Ethernet ile bağlı değil: Ethernet kablosunu radyonun AUX1 ya da AUX2 portuna (ya da radyoya bağlı bir switch'e) tak.`, `${name} is not connected to the radio by Ethernet: plug its cable into AUX1 or AUX2 on the radio (or into a switch connected to the radio).`), [n.id])]
  })]
}

/** A junction (WAGO) rated below the breaker of the channel it sits on. */
const junctionRating: Rule = ({ project: p, feeds, L }) => feeds.flatMap(f => f.amps === undefined ? [] : [...new Set(p.wires
  .filter(w => f.wireIds.includes(w.id)).flatMap(w => [w.from[0], w.to[0]]))]
  .filter(id => (defOf(p, id)?.maxAmps ?? Infinity) < f.amps!)
  .map(id => err('iyi-uygulama', L(`${nameOf(p, id)} en çok ${defOf(p, id)!.maxAmps}A taşır ama ${channel(f.slot.group, L)} ${f.amps}A sigortalı; bağlantı parçası sigortadan düşük akıma göre.`, `${nameOf(p, id)} carries at most ${defOf(p, id)!.maxAmps} A but ${channel(f.slot.group, L)} is fused at ${f.amps} A; the connector is rated below the fuse.`), [id], f.wireIds)))

export const powerRules: Rule[] = [
  battery, mainPath, supply, unfused, fuseRating, onePerTerminal, capacity, oneController, regulatorBreaker, wireGauge,
  wireColor, reversed, signalLight, motorPairs, motorSensor, headerSensor, ledData, ledCurrent, quadPair, railSupply, voltage, mpmTotal, controlSystem, ethernet, usbCamera, mxpBoard, junctionRating,
]
