// Rule text checked against the 2026 FRC Game Manual, section 8.6 and R709:
// https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import type { PortRef, Project, Wire } from '../../project'
import type { Ctx, Finding, Rule } from '../validate'
import { WIRE_COLORS } from '../../wire'
import { usbAttached } from './can'

// R622 Table 8-4: [highest protection amps, thinnest allowed AWG]; first row that covers the value wins.
const MIN_AWG: Record<'breaker' | 'fuse', [number, number][]> = {
  breaker: [[5, 22], [20, 18], [30, 14], [40, 12]],
  fuse: [[1, 26], [2, 24], [10, 22], [20, 18]],
}
/** The protection the rules ask for by load: roboRIO and radio exactly 10A (R615, R617), a VRM at most 20A (R621). */
export const LOAD_AMPS: Partial<Record<NonNullable<DeviceDef['role']>, number>> = { controller: 10, radio: 10, regulator: 20 }
/** Thinnest AWG R622 allows behind a protection of `amps`; an ATO slot is read as a breaker, an ATM slot as a fuse. */
export const minAwgFor = (type: 'ato' | 'atm', amps: number) => MIN_AWG[type === 'ato' ? 'breaker' : 'fuse'].find(([a]) => amps <= a)?.[1] ?? 12
// R624: positive red/yellow/white/brown (or black-with-stripe), negative black/blue.
const POS_COLORS = new Set(['red', 'yellow', 'white', 'brown'])
const NEG_COLORS = new Set(['black', 'blue'])
const NOT_LOADS = new Set<DeviceDef['role']>(['battery', 'main_breaker', 'pd', 'junction'])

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
const channel = (g: string) => g.startsWith('out_')
  ? `${g.slice(4).toUpperCase().replace('_', '/').replace('MA', 'mA')} çıkışı`
  : `${Number(g.slice(2))}. kanal`
const isEncoder = (p: Project, id: string) => defOf(p, id)?.id === 'through_bore_encoder'
const portName = (p: Project, r: PortRef) => `${nameOf(p, r[0])} ${defOf(p, r[0])?.ports.find(x => x.id === r[1])?.label ?? ''}`.trim()
/** A roboRIO DIO header 5V pin: a 5V rail for low-current sensors (NI roboRIO user manual, table 1). */
const isDio5v = (p: Project, r: PortRef) => defOf(p, r[0])?.role === 'controller' && /^dio\d+_5v$/.test(r[1])
const onDio5v = ({ project: p, nets }: Ctx, id: string, port: string) => nets.ports(nets.of([id, port])).some(r => isDio5v(p, r))
const colorName = (c: string) => WIRE_COLORS.find(x => x.id === c)?.name.toLocaleLowerCase('tr') ?? c

const battery: Rule = ({ project: p }) => {
  const bats = byRole(p, 'battery')
  if (!bats.length) return [err('R601', 'Akü yok: robotta tek bir 12V akü olmalı.')]
  if (bats.length > 1) return [err('R601', `Robotta ${bats.length} akü var; yalnız bir tane olmalı.`, bats.map(b => b.id))]
  return []
}

const mainPath: Rule = ({ project: p }) => {
  const out: Finding[] = []
  const [bats, brks, pds] = [byRole(p, 'battery'), byRole(p, 'main_breaker'), byRole(p, 'pd')]
  if (brks.length !== 1) out.push(err('R609', brks.length ? 'Birden fazla ana şalter var; yalnız bir 120A ana şalter olmalı.' : '120A ana şalter yok.', brks.map(n => n.id)))
  if (pds.length !== 1) out.push(err('R609', pds.length ? 'Birden fazla güç dağıtım kartı (PD) var; yalnız bir tane olmalı.' : 'Güç dağıtım kartı (PD) yok.', pds.map(n => n.id)))
  if (bats.length !== 1 || brks.length !== 1 || pds.length !== 1) return out
  const [bat, brk, pd] = [bats[0]!.id, brks[0]!.id, pds[0]!.id]
  // Studs swapped (battery on AUX, PD on BATT): one finding, then the gauge of those wires is still checked.
  const swapped = !wireBetween(p, [bat, 'pos'], [brk, 'batt']) && wireBetween(p, [bat, 'pos'], [brk, 'aux']) && wireBetween(p, [brk, 'batt'], [pd, 'main_pos'])
  if (swapped) out.push(err('iyi-uygulama', `${nameOf(p, brk)} ters bağlı: akü + kablosu BATT ucuna, ${nameOf(p, pd)} + kablosu AUX ucuna gitmeli.`, [bat, brk, pd]))
  const [inStud, outStud] = swapped ? ['aux', 'batt'] : ['batt', 'aux']
  const legs: [PortRef, PortRef][] = [[[bat, 'pos'], [brk, inStud]], [[brk, outStud], [pd, 'main_pos']], [[bat, 'neg'], [pd, 'main_neg']]]
  for (const [a, b] of legs) {
    const text = `${portName(p, a)} → ${portName(p, b)}`
    const w = wireBetween(p, a, b)
    if (!w) out.push(err('R609', `${text} doğrudan tek kabloyla bağlı olmalı.`, [a[0], b[0]]))
    else if (w.awg > 6) out.push(err('R609', `${text} kablosu en az 6 AWG olmalı (şu an ${w.awg} AWG).`, [a[0], b[0]], [w.id]))
  }
  return out
}

/** R610 for general loads, R615 for the roboRIO, R616/R617 for the radio. */
const supply: Rule = (ctx) => {
  const { project: p, nets, feeds } = ctx
  const out: Finding[] = []
  const mainNets = new Set([
    ...byRole(p, 'battery').map(n => nets.of([n.id, 'pos'])),
    ...byRole(p, 'pd').map(n => nets.of([n.id, 'main_pos'])),
  ])
  for (const n of p.nodes) {
    const def = catalog[n.device]
    const pos = def?.ports.find(x => x.kind === 'power_pos')
    if (!def || !pos || NOT_LOADS.has(def.role)) continue
    const neg = def.ports.find(x => x.kind === 'power_neg')
    const rule = def.role === 'controller' ? 'R615' : def.role === 'radio' ? 'R617' : 'R610'
    const name = nameOf(p, n.id)
    if (mainNets.has(nets.of([n.id, pos.id]))) {
      out.push(err('R610', `${name} PD ana girişine ya da doğrudan aküye bağlı; yalnız PD'nin sigortalı bir kanalından beslenmeli.`, [n.id]))
      continue
    }
    // The encoder's supply is checked by `encoder`; anything on a DIO 5V pin by `dioSupply`. The CANivore is USB-powered and V+/V-
    // are optional redundancy (CTRE CANivore User's Guide; v6 docs "V+/V- or USB power"): USB on the roboRIO = powered.
    const vWired = p.wires.some(w => same(w.from, [n.id, pos.id]) || same(w.to, [n.id, pos.id]))
    if (isEncoder(p, n.id) || onDio5v(ctx, n.id, pos.id) || (def.role === 'can_bridge' && !vWired && usbAttached(p, nets, n.id))) continue
    const mine = feeds.filter(f => f.loadNodeIds.includes(n.id))
    if (!mine.length) {
      // A load on a VRM / MPM output is unfed because that VRM / MPM is not itself on a PD channel (e.g. VRM on an MPM).
      const sub = nets.ports(nets.of([n.id, pos.id])).find(r => r[1] !== 'pos' && ['regulator', 'sub_pd'].includes(defOf(p, r[0])?.role ?? ''))?.[0]
      const hint = sub ? ` ${nameOf(p, sub)} doğrudan PD'nin bir kanalından beslenmeli; VRM ya da MPM başka bir VRM/MPM çıkışından beslenemez.` : ''
      out.push(err(def.role === 'radio' ? 'R616' : rule, `${name} PD'nin sigortalı bir kanalından beslenmiyor.${hint}`, [n.id, ...(sub ? [sub] : [])]))
      continue
    }
    if (mine.length > 1) {
      out.push(err(rule, `${name} birden fazla PD kanalından besleniyor; tek bir kanal çifti olmalı.`, [n.id, ...mine.map(f => f.sourceNodeId)]))
      continue
    }
    const f = mine[0]!
    const ids = [n.id, f.sourceNodeId]
    const fromPd = defOf(p, f.sourceNodeId)?.role === 'pd'
    if (!fromPd && def.role === 'motor_controller') {
      out.push(err('R621', `${name} ${nameOf(p, f.sourceNodeId)} çıkışından besleniyor; motor sürücüsü PD'deki kendi sigortasına bağlı olmalı.`, ids, f.wireIds))
      continue
    }
    if (neg && !p.wires.some(w => f.wireIds.includes(w.id) && (same(w.from, [n.id, neg.id]) || same(w.to, [n.id, neg.id])))) {
      out.push(err(rule, `${name} eksi ucu, beslendiği ${channel(f.slot.group)} eksi terminaline bağlı olmalı.`, ids, f.wireIds))
    }
    if (rule === 'R610') continue
    const problems = [
      !fromPd && `${nameOf(p, f.sourceNodeId)} üzerinden`,
      f.slot.switched && 'anahtarlı kanalda',
      f.amps !== LOAD_AMPS[def.role!] && (f.amps === undefined ? 'sigorta yok' : `şu an ${f.amps}A`),
      f.loadNodeIds.length > 1 && 'kanalda başka yük var',
    ].filter(Boolean)
    if (problems.length) {
      out.push(err(rule, `${name} 10A sigortalı, anahtarsız bir kanala tek başına bağlı olmalı (${problems.join(', ')}).`, [...ids, ...f.loadNodeIds], f.wireIds))
    }
  }
  return out
}

const unfused: Rule = ({ project: p, feeds }) => feeds.filter(f => f.amps === undefined).map(f =>
  err('iyi-uygulama', `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group)} kablolu ama sigortası takılı değil.`, [f.sourceNodeId, ...f.loadNodeIds], f.wireIds))

const fuseRating: Rule = ({ project: p }) => [...byRole(p, 'pd'), ...byRole(p, 'sub_pd')].flatMap(n => (catalog[n.device]!.slots ?? []).flatMap((s) => {
  const amps = n.slots?.[s.id]
  if (amps === undefined || amps <= s.maxAmps) return []
  // R619: PD breakers 40A or lower; R620: PDH ATM fuses 15A or lower. MPM channels: REV's 15A rating, not a manual rule.
  const rule = catalog[n.device]!.role !== 'pd' ? 'iyi-uygulama' : s.type === 'ato' ? 'R619' : 'R620'
  return [err(rule, `${nameOf(p, n.id)} ${channel(s.group)} en çok ${s.maxAmps}A olabilir (şu an ${amps}A).`, [n.id])]
}))

const onePerTerminal: Rule = ({ project: p }) => byRole(p, 'pd').flatMap(n => catalog[n.device]!.ports.flatMap((port) => {
  const ws = p.wires.filter(w => same(w.from, [n.id, port.id]) || same(w.to, [n.id, port.id]))
  return ws.length > 1
    ? [err('R618', `${nameOf(p, n.id)} ${port.label} terminalinde ${ws.length} kablo var; terminal başına tek kablo olur, gerekirse WAGO ile birleştirin.`, [n.id], ws.map(w => w.id))]
    : []
}))

const oneController: Rule = ({ project: p, feeds }) => feeds.flatMap((f) => {
  const mcs = f.loadNodeIds.filter(id => defOf(p, id)?.role === 'motor_controller')
  return mcs.length && f.loadNodeIds.length > 1
    ? [err('R621', `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group)}: motor sürücüsü kendi sigortasında tek başına olmalı (${f.loadNodeIds.map(id => nameOf(p, id)).join(', ')}).`, [f.sourceNodeId, ...f.loadNodeIds], f.wireIds)]
    : []
})

const wireGauge: Rule = ({ project: p, feeds }) => feeds.flatMap((f) => {
  if (f.amps === undefined) return []
  // shortcut: ATO slots are read as breakers and ATM slots as fuses; a slot does not record which part is installed.
  // R622 Table 8-4: VRM 2A circuits 22 AWG; VRM 500mA outputs are SIGNAL LEVEL, 28 AWG.
  const min = defOf(p, f.sourceNodeId)?.role === 'regulator' ? (f.amps >= 2 ? 22 : 28)
    : minAwgFor(f.slot.type, f.amps)
  return p.wires.filter(w => f.wireIds.includes(w.id) && w.awg > min).map(w =>
    err('R622', `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group)} ${f.amps}A: kablo en az ${min} AWG olmalı (şu an ${w.awg} AWG).`, [f.sourceNodeId, ...f.loadNodeIds], [w.id]))
})

/** Polarity of each net from the power ports on it. */
const polarity = ({ project: p, nets }: Ctx, w: Wire) => {
  const kinds = nets.ports(nets.of(w.from)).map(r => defOf(p, r[0])?.ports.find(x => x.id === r[1])?.kind)
  return { pos: kinds.includes('power_pos'), neg: kinds.includes('power_neg') }
}

const wireColor: Rule = (ctx) => ctx.project.wires.flatMap((w) => {
  const { pos, neg } = polarity(ctx, w)
  const ends = [w.from[0], w.to[0]]
  if (pos && !neg && !POS_COLORS.has(w.color)) return [err('R624', `Artı hattaki kablo kırmızı, sarı, beyaz ya da kahverengi olmalı (şu an ${colorName(w.color)}).`, ends, [w.id])]
  if (neg && !pos && !NEG_COLORS.has(w.color)) return [err('R624', `Eksi hattaki kablo siyah ya da mavi olmalı (şu an ${colorName(w.color)}).`, ends, [w.id])]
  return []
})

const reversed: Rule = (ctx) => {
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
    `Artı ve eksi aynı hatta: kutup ters ya da kısa devre (${[...nodeIds].map(id => nameOf(ctx.project, id)).join(', ')}).`, [...nodeIds], wireIds))
}

const signalLight: Rule = ({ project: p, nets }) => {
  const rsls = byRole(p, 'rsl'), rios = byRole(p, 'controller')
  if (!rsls.length) return [err('R709', 'RSL (robot sinyal lambası) yok; en az bir RSL roboRIO RSL portuna bağlı olmalı.')]
  const out: Finding[] = []
  if (rsls.length > 2) out.push(err('R709', `Robotta ${rsls.length} RSL var; en çok iki olabilir.`, rsls.map(n => n.id)))
  const joined = (a: PortRef, b: PortRef) => nets.of(a) === nets.of(b)
  const rioIds = rios.map(r => r.id)
  for (const l of rsls) {
    const name = nameOf(p, l.id)
    const e = (message: string) => out.push(err('R709', `${name}: ${message}`, [l.id, ...rioIds]))
    // WPILib: roboRIO S to Lb, GND to N, La and Lb jumpered; with the jumper S on La is the same terminal.
    if (!rios.some(r => joined([r.id, 'rsl_s'], [l.id, 'lb']) || joined([r.id, 'rsl_s'], [l.id, 'la']))) {
      e('roboRIO RSL portunun S ucunu RSL\'nin Lb ucuna bağla.')
    }
    if (!rios.some(r => joined([r.id, 'rsl_gnd'], [l.id, 'n']))) e('roboRIO RSL portunun GND ucunu RSL\'nin N (orta) ucuna bağla.')
    if (!joined([l.id, 'la'], [l.id, 'lb'])) e('La ile Lb arasına kısa bir köprü kablosu tak; R709 lambanın sabit yanması için bu köprüyü ister.')
    const others = [...new Set(['la', 'n', 'lb'].flatMap(x => nets.ports(nets.of([l.id, x])))
      .filter(r => r[0] !== l.id && !(rioIds.includes(r[0]) && /^rsl_/.test(r[1]))).map(r => r[0]))]
    if (others.length) e(`yalnız roboRIO'nun RSL portundan (S ve GND) beslenir; ${others.map(id => nameOf(p, id)).join(', ')} bağlantısını kaldır.`)
  }
  return out
}

/**
 * Each phase of a brushless motor reaches the same-named phase of one controller. Crossed phases on a sensored
 * brushless motor make it stall or run rough; REV and CTRE wire A-A, B-B, C-C.
 */
const motorPairs: Rule = ({ project: p, nets }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  const other = def?.role === 'motor' ? 'motor_controller' : def?.role === 'motor_controller' && !def.integratedMotor ? 'motor' : undefined
  if (!def || !other) return []
  const name = nameOf(p, n.id)
  const phases = def.ports.filter(x => x.kind === 'motor_phase')
  const reach = phases.map(x => ({ phase: x, at: nets.ports(nets.of([n.id, x.id])).filter(r => defOf(p, r[0])?.role === other) }))
  const peers = [...new Set(reach.flatMap(x => x.at.map(r => r[0])))]
  if (!peers.length) return [warn('iyi-uygulama', other === 'motor' ? `${name} sürücüsüne motor bağlı değil.` : `${name} motoru bir sürücüye bağlı değil.`, [n.id])]
  const e = (message: string) => [err('iyi-uygulama', message, [n.id, ...peers])]
  if (other === 'motor') return peers.length > 1 ? e(`${name} sürücüsüne birden fazla motor bağlı (${peers.map(id => nameOf(p, id)).join(', ')}); her sürücü tek bir motor sürer.`) : []
  if (peers.length > 1) return e(`${name} motorunun fazları farklı sürücülere gidiyor (${peers.map(id => nameOf(p, id)).join(', ')}); üç faz da tek bir sürücüye bağlı olmalı.`)
  const loose = reach.filter(x => !x.at.length).map(x => x.phase.id.toUpperCase())
  if (loose.length) return e(`${name} motorunun ${loose.join(', ')} fazı sürücüye bağlı değil; üç faz da aynı sürücüye bağlı olmalı.`)
  const crossed = reach.filter(x => x.at.some(r => r[1] !== x.phase.id))
  if (crossed.length) {
    const pairs = crossed.map(x => `${x.phase.id.toUpperCase()} → ${x.at.map(r => r[1].toUpperCase()).join('/')}`).join(', ')
    return e(`${name} motorunun fazları sürücüde çapraz bağlı (${pairs}); her faz sürücünün aynı adlı ucuna (A → A, B → B, C → C) gitmeli.`)
  }
  return []
})

/** R621 Table 8-3: an additional (non-radio) VRM is protected by up to 20A, at most 3 VRMs/PCMs/PHs per breaker, nothing else on it. */
const regulatorBreaker: Rule = ({ project: p, feeds }) => feeds.flatMap((f) => {
  if (defOf(p, f.sourceNodeId)?.role !== 'pd') return []
  const vrms = f.loadNodeIds.filter(id => defOf(p, id)?.role === 'regulator')
  if (!vrms.length) return []
  const problems = [
    f.amps !== undefined && f.amps > LOAD_AMPS.regulator! && `şu an ${f.amps}A, en çok ${LOAD_AMPS.regulator}A`,
    vrms.length > 3 && `${vrms.length} VRM, en çok 3`,
    vrms.length < f.loadNodeIds.length && 'kanalda VRM dışında yük var',
  ].filter(Boolean)
  return problems.length
    ? [err('R621', `${nameOf(p, f.sourceNodeId)} ${channel(f.slot.group)}: VRM kanalı kurala uymuyor (${problems.join(', ')}).`, [f.sourceNodeId, ...f.loadNodeIds], f.wireIds)]
    : []
})

/** Wires per terminal beyond the port's `maxWires` (PD terminals are R618's). */
const capacity: Rule = ({ project: p }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  if (!def || def.role === 'pd') return []
  return def.ports.flatMap((port) => {
    const ws = p.wires.filter(w => same(w.from, [n.id, port.id]) || same(w.to, [n.id, port.id]))
    const max = port.maxWires ?? 1
    return ws.length > max
      ? [err('iyi-uygulama', `${nameOf(p, n.id)} ${port.label} terminalinde ${ws.length} kablo var; bu terminale en fazla ${max} kablo girer.`, [n.id], ws.map(w => w.id))]
      : []
  })
})

/**
 * The Through Bore Encoder needs a signal lead and a 5V supply: +V and GND on a roboRIO DIO header's 5V and GND pins
 * (any channel) or on a VRM 5V output. A +V on another source is the `voltage` rule's finding.
 */
const encoder: Rule = ({ project: p, nets }) => p.nodes.filter(n => isEncoder(p, n.id)).flatMap((n) => {
  const name = nameOf(p, n.id)
  const def = catalog[n.device]!
  const wired = (port: string) => p.wires.some(w => same(w.from, [n.id, port]) || same(w.to, [n.id, port]))
  if (!def.ports.some(x => x.kind === 'signal' && wired(x.id))) {
    return [warn('iyi-uygulama', `${name} sinyal ucu bağlı değil; ABS ya da ENC A ucunu roboRIO'nun bir DIO S pinine bağla.`, [n.id])]
  }
  const pos = nets.ports(nets.of([n.id, 'pos'])).filter(r => r[0] !== n.id)
  const neg = nets.ports(nets.of([n.id, 'neg'])).filter(r => r[0] !== n.id)
  const supplied = pos.some(r => sourceVolts(p, r) !== undefined)
    && neg.some(r => defOf(p, r[0])?.ports.find(x => x.id === r[1])?.kind === 'power_neg')
  if (supplied || pos.some(r => sourceVolts(p, r) !== 5 && sourceVolts(p, r) !== undefined)) return []
  return [err('iyi-uygulama', `${name} sinyali bağlı ama beslemesi yok: +V ucunu roboRIO DIO başlığındaki 5V pinine, GND ucunu aynı başlığın GND pinine bağla.`, [n.id])]
})

/** A DIO 5V pin feeds only low-current 5V sensors; a device that cannot run on 5V is the `voltage` rule's finding. */
const dioSupply: Rule = ctx => ctx.project.nodes.flatMap((n) => {
  const def = catalog[n.device]
  const pos = def?.ports.find(x => x.kind === 'power_pos')
  if (!def || !pos || NOT_LOADS.has(def.role) || def.role === 'controller' || !onDio5v(ctx, n.id, pos.id)) return []
  const [min, max] = def.supply ?? [12, 12]
  return min <= 5 && max > 5
    ? [err('iyi-uygulama', `${nameOf(ctx.project, n.id)} roboRIO DIO 5V pininden beslenemez; bu pin yalnız enkoder gibi düşük akımlı 5V sensörler içindir. PD'nin sigortalı bir kanalından besle.`, [n.id])]
    : []
})

/** Voltage a source terminal puts on its net: VRM outputs per group, every other supply terminal the 12V system. */
const sourceVolts = (p: Project, r: PortRef): number | undefined => {
  const role = defOf(p, r[0])?.role
  if (role === 'controller') return isDio5v(p, r) ? 5 : undefined
  if (role === 'regulator') return /^out_5v_\w+_pos(_2)?$/.test(r[1]) ? 5 : /^out_12v_\w+_pos(_2)?$/.test(r[1]) ? 12 : undefined
  if (role === 'pd' || role === 'sub_pd') return /^(ch\d+|main)_pos$/.test(r[1]) ? 12 : undefined
  return role === 'battery' && r[1] === 'pos' ? 12 : role === 'main_breaker' ? 12 : undefined
}

/** A device's positive supply pin reaches a voltage it does not accept (default: the 12V system voltage only). */
const voltage: Rule = ({ project: p, nets }) => p.nodes.flatMap((n) => {
  const def = catalog[n.device]
  const pos = def?.ports.find(x => x.kind === 'power_pos')
  if (!def || !pos || NOT_LOADS.has(def.role)) return []
  const [min, max] = def.supply ?? [12, 12]
  const bad = [...new Set(nets.ports(nets.of([n.id, pos.id])).map(r => sourceVolts(p, r)))]
    .filter((v): v is number => v !== undefined && (v < min || v > max))
  if (!bad.length) return []
  const v = (x: number) => String(x).replace('.', ',')
  const accepts = min === max ? `${v(min)}V` : `${v(min)}–${v(max)}V`
  return [err('iyi-uygulama', `${nameOf(p, n.id)} ${accepts} ile çalışır ama ${pos.label} ucu ${bad.join('V ve ')}V beslemeye bağlı; uygun gerilimli bir çıkıştan beslenmeli.`, [n.id])]
})

/** REV MPM: 40A for the whole device, whatever the per-channel fuses add up to. */
const mpmTotal: Rule = ({ project: p }) => byRole(p, 'sub_pd').flatMap((n) => {
  const sum = Object.values(n.slots ?? {}).reduce((a, b) => a + b, 0)
  return sum > 40
    ? [warn('iyi-uygulama', `${nameOf(p, n.id)} toplam en çok 40A taşır; takılı sigortaların toplamı ${sum}A.`, [n.id])]
    : []
})

/** R701 one roboRIO controls the robot; R702 the radio is the only way to talk to it. */
const controlSystem: Rule = ({ project: p }) => [
  ...(byRole(p, 'controller').length ? [] : [err('R701', 'roboRIO yok: robot tek bir roboRIO ile kontrol edilmeli.')]),
  ...(byRole(p, 'radio').length ? [] : [err('R702', 'Radyo yok: robotla iletişim yalnız belirtilen radyo (VH-109) üzerinden olur.')]),
]

/**
 * R703: the roboRIO Ethernet goes straight to the radio RIO port. Every other Ethernet device must reach a radio port
 * over Ethernet wires, directly or through a switch (whose ports are one net).
 */
const ethernet: Rule = ({ project: p, nets }) => {
  const radios = byRole(p, 'radio')
  if (!radios.length) return []
  return p.nodes.flatMap((n) => {
    const def = catalog[n.device]
    const eth = def?.ports.filter(x => x.kind === 'ethernet') ?? []
    if (!def || !eth.length || def.role === 'radio') return []
    const name = nameOf(p, n.id)
    if (def.role === 'controller') {
      return radios.some(r => eth.some(x => wireBetween(p, [n.id, x.id], [r.id, 'rio'])))
        ? []
        : [err('R703', `${name} Ethernet ucu radyonun RIO portuna doğrudan bir Ethernet kablosuyla bağlı olmalı.`, [n.id, ...radios.map(r => r.id)])]
    }
    const reaches = eth.some(x => nets.ports(nets.of([n.id, x.id])).some(r => defOf(p, r[0])?.role === 'radio'))
    return reaches
      ? []
      : [err('iyi-uygulama', `${name} radyoya Ethernet ile bağlı değil: Ethernet kablosunu radyonun AUX1 ya da AUX2 portuna (ya da radyoya bağlı bir switch'e) tak.`, [n.id])]
  })
}

/** A junction (WAGO) rated below the breaker of the channel it sits on. */
const junctionRating: Rule = ({ project: p, feeds }) => feeds.flatMap(f => f.amps === undefined ? [] : [...new Set(p.wires
  .filter(w => f.wireIds.includes(w.id)).flatMap(w => [w.from[0], w.to[0]]))]
  .filter(id => (defOf(p, id)?.maxAmps ?? Infinity) < f.amps!)
  .map(id => err('iyi-uygulama', `${nameOf(p, id)} en çok ${defOf(p, id)!.maxAmps}A taşır ama ${channel(f.slot.group)} ${f.amps}A sigortalı; bağlantı parçası sigortadan düşük akıma göre.`, [id], f.wireIds)))

export const powerRules: Rule[] = [
  battery, mainPath, supply, unfused, fuseRating, onePerTerminal, capacity, oneController, regulatorBreaker, wireGauge,
  wireColor, reversed, signalLight, motorPairs, encoder, dioSupply, voltage, mpmTotal, controlSystem, ethernet, junctionRating,
]
