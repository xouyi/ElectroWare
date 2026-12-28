// Pneumatics and servos. Rule text checked against the 2026 FRC Game Manual, sections 8.5-8.8:
// https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm
//   R505 Table 8-2 (compressor and valves on a PCM/PH, one valve per channel), R506 (what may power a servo), R621 Table 8-3 (breakers),
//   R622 Table 8-4 (compressor output 18 AWG), R712 (SPM inputs), R715 (PCM, PH, Servo Hub on the roboRIO CAN), R806, R812
// Vendor limits are cited in the device files. A Spike or Automation Direct relay may also run a compressor; the catalog has none.
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import { DEFAULT_SOLENOID_VOLTS } from '../../project'
import type { PortRef, Project } from '../../project'
import type { Nets } from '../nets'
import type { Ctx, Finding, Rule } from '../validate'
import { controllerName, isPreview, previewTag } from './can'

/** Amps the roboRIO gives on its 6 V PWM rail (2026 manual, note under R501). */
const RIO_SERVO_AMPS = 2.2
const COMPRESSOR_AWG = 18
const MODULE_AMPS = 20

const defOf = (p: Project, id: string): DeviceDef | undefined => catalog[p.nodes.find(n => n.id === id)?.device ?? '']
const roleOf = (p: Project, id: string) => defOf(p, id)?.role
const nameOf = (p: Project, id: string) => {
  const n = p.nodes.find(x => x.id === id)
  return n?.label ?? (n && catalog[n.device]?.name) ?? id
}
const byRole = (p: Project, role: DeviceDef['role']) => p.nodes.filter(n => catalog[n.device]?.role === role)
const finding = (severity: Finding['severity'], rule: string, message: string, nodeIds: string[], wireIds: string[] = []): Finding =>
  ({ severity, rule, message, nodeIds: [...new Set(nodeIds)], wireIds })
const PRACTICE = 'iyi-uygulama'

/** Terminals on the net of `ref` that belong to other parts of role `role` and match `port`. */
const reach = (p: Project, nets: Nets, ref: PortRef, role: DeviceDef['role'], port: RegExp): PortRef[] =>
  nets.ports(nets.of(ref)).filter(r => r[0] !== ref[0] && roleOf(p, r[0]) === role && port.test(r[1]))
const joined = (nets: Nets, a: PortRef, b: PortRef) => nets.of(a) === nets.of(b)

/** The module whose compressor output feeds this compressor: both leads on one PCM / PH. */
const moduleOf = (p: Project, nets: Nets, compressor: string): string | undefined =>
  reach(p, nets, [compressor, 'pos'], 'pneumatics', /^comp_pos$/).map(r => r[0]).find(m => joined(nets, [compressor, 'neg'], [m, 'comp_neg']))
/** A PCM / PH with a compressor on its output: it needs a breaker of its own (R621). */
export const runsCompressor = (p: Project, nets: Nets, id: string) =>
  roleOf(p, id) === 'pneumatics' && nets.ports(nets.of([id, 'comp_pos'])).some(r => roleOf(p, r[0]) === 'compressor')

const switchOn = (nets: Nets, sw: string, m: string) =>
  (joined(nets, [sw, 'a'], [m, 'psw_1']) && joined(nets, [sw, 'b'], [m, 'psw_2']))
  || (joined(nets, [sw, 'a'], [m, 'psw_2']) && joined(nets, [sw, 'b'], [m, 'psw_1']))
/** The analog port of a PH that holds all three leads of the sensor. */
const sensorPort = (p: Project, nets: Nets, sensor: string): PortRef | undefined =>
  reach(p, nets, [sensor, 'sig'], 'pneumatics', /^analog\d$/)
    .find(([m, port]) => joined(nets, [sensor, 'pos'], [m, `${port}_5v`]) && joined(nets, [sensor, 'neg'], [m, `${port}_gnd`]))

const compressors: Rule = ({ project: p, nets, L }) => {
  const all = byRole(p, 'compressor')
  const out: Finding[] = []
  if (all.length > 1) out.push(finding('error', 'R806', L(`Robotta ${all.length} kompresör var; yalnız bir tane olabilir.`, `The robot has ${all.length} compressors; there may be only one.`), all.map(n => n.id)))
  const valves = byRole(p, 'solenoid')
  if (!all.length && valves.length) out.push(finding('warning', 'R806', L('Valf var ama kompresör yok; robotun basınçlı havası yalnız üzerindeki tek kompresörden gelebilir.', 'There are valves but no compressor; compressed air may come only from the one compressor on the robot.'), valves.map(n => n.id)))
  for (const { id } of all) {
    const m = moduleOf(p, nets, id)
    const name = nameOf(p, id)
    if (!m) {
      out.push(finding('error', 'R505', L(`${name} + ve − uçlarını bir PCM ya da PH'nin kompresör çıkışına bağla; kompresörü PD kanalı ya da motor sürücüsü besleyemez.`, `Wire + and − of ${name} to the compressor output of a PCM or PH; a PD channel or a motor controller may not feed it.`), [id]))
      continue
    }
    for (const w of p.wires) {
      if (w.awg <= COMPRESSOR_AWG || ![[id, 'pos'], [id, 'neg']].some(r => joined(nets, w.from, r as PortRef))) continue
      out.push(finding('error', 'R622', L(`${nameOf(p, m)} kompresör çıkışı: kablo en az ${COMPRESSOR_AWG} AWG olmalı (şu an ${w.awg} AWG).`, `${nameOf(p, m)} compressor output: wire must be at least ${COMPRESSOR_AWG} AWG (now ${w.awg} AWG).`), [m, id], [w.id]))
    }
    const guarded = byRole(p, 'pressure_switch').some(s => switchOn(nets, s.id, m))
      || byRole(p, 'pressure_sensor').some((s) => { const at = sensorPort(p, nets, s.id); return at?.[0] === m && at[1] === 'analog0' })
    if (guarded) continue
    const ph = defOf(p, m)!.ports.some(x => x.id === 'analog0')
    out.push(finding('error', 'R812', L(`${nameOf(p, m)} kompresörü durduracak basınç bilgisini almıyor: basınç şalterinin iki ucunu bu modülün basınç şalteri girişine bağla${ph ? " ya da REV analog basınç sensörünü analog 0'a tak" : ''}.`, `${nameOf(p, m)} has nothing to stop the compressor: wire both terminals of a pressure switch to this module's pressure switch input${ph ? ', or plug a REV analog pressure sensor into analog 0' : ''}.`), [m, id, ...byRole(p, 'pressure_switch').map(n => n.id)]))
  }
  return out
}

const pressure: Rule = ({ project: p, nets, L }) => {
  const modules = byRole(p, 'pneumatics')
  // With a compressor on a module the R812 finding already names a loose switch.
  const reported = modules.some(m => runsCompressor(p, nets, m.id))
  return [
    ...byRole(p, 'pressure_switch').filter(s => !reported && !modules.some(m => switchOn(nets, s.id, m.id))).map(s =>
      finding('warning', PRACTICE, L(`${nameOf(p, s.id)} bağlı değil; iki ucunu PCM ya da PH'nin basınç şalteri girişine bağla.`, `${nameOf(p, s.id)} is not connected; wire both terminals to the pressure switch input of a PCM or PH.`), [s.id])),
    ...byRole(p, 'pressure_sensor').filter(s => !sensorPort(p, nets, s.id)).map(s =>
      finding('error', PRACTICE, L(`${nameOf(p, s.id)} S, 5V ve GND uçlarının üçü de bir REV Pneumatic Hub'ın aynı analog portunda olmalı.`, `S, 5V and GND of ${nameOf(p, s.id)} must all be on the same analog port of a REV Pneumatic Hub.`), [s.id])),
  ]
}

const solenoids: Rule = ({ project: p, nets, L }) => {
  const out: Finding[] = []
  const users = new Map<string, string[]>()
  const volts = (id: string) => p.nodes.find(n => n.id === id)?.volts ?? DEFAULT_SOLENOID_VOLTS
  for (const { id } of byRole(p, 'solenoid')) {
    const name = nameOf(p, id)
    const wrong = new Set<string>()
    for (const pos of defOf(p, id)!.ports.filter(x => x.kind === 'power_pos')) {
      const neg = pos.id.replace('pos', 'neg')
      const at = reach(p, nets, [id, pos.id], 'pneumatics', /^sol\d+_pos$/).find(([m, port]) => joined(nets, [id, neg], [m, port.replace('pos', 'neg')]))
      const coil = pos.group ? L(`${name} ${pos.group.toUpperCase()} bobini`, `Coil ${pos.group.toUpperCase()} of ${name}`) : name
      if (!at) {
        out.push(finding('error', 'R505', L(`${coil}: + ve − uçlarının ikisi de PCM ya da PH'de aynı numaralı solenoid kanalında olmalı.`, `${coil}: both + and − must be on the same numbered solenoid channel of a PCM or PH.`), [id]))
        continue
      }
      users.set(at.join('\u0000'), [...users.get(at.join('\u0000')) ?? [], id])
      if (volts(at[0]) !== volts(id)) wrong.add(at[0])
    }
    for (const m of wrong) out.push(finding('error', PRACTICE, L(`${name} ${volts(id)}V bobinli ama ${nameOf(p, m)} ${volts(m)}V'a ayarlı; ikisi aynı olmalı.`, `${name} has a ${volts(id)}V coil but ${nameOf(p, m)} is set to ${volts(m)}V; they must match.`), [id, m]))
  }
  for (const [key, ids] of users) {
    if (ids.length < 2) continue
    const [m, port] = key.split('\u0000') as PortRef
    const n = /\d+/.exec(port)![0]
    out.push(finding('error', 'R505', L(`${nameOf(p, m)} ${n}. solenoid kanalında ${ids.length} bobin var; kanal başına bir bobin olur.`, `Solenoid channel ${n} of ${nameOf(p, m)} has ${ids.length} coils; one per channel.`), [m, ...ids]))
  }
  return out
}

/** R621 Table 8-3 for a PCM/PH and a Servo Hub or Servo Power Module. Channels that also hold a VRM are `regulatorBreaker`'s. */
const moduleBreaker: Rule = ({ project: p, nets, feeds, L }) => feeds.flatMap((f) => {
  if (roleOf(p, f.sourceNodeId) !== 'pd' || f.loadNodeIds.some(id => roleOf(p, id) === 'regulator')) return []
  const own = f.loadNodeIds.filter(id => ['pneumatics', 'servo_power'].includes(roleOf(p, id) ?? ''))
  if (!own.length) return []
  const alone = own.find(id => roleOf(p, id) === 'servo_power' || runsCompressor(p, nets, id))
  const problems = [
    f.amps !== undefined && f.amps > MODULE_AMPS && L(`şu an ${f.amps}A, en çok ${MODULE_AMPS}A`, `now ${f.amps} A, at most ${MODULE_AMPS} A`),
    alone && f.loadNodeIds.length > 1 && L(`${nameOf(p, alone)} kanalında tek başına olmalı`, `${nameOf(p, alone)} must be alone on its channel`),
    !alone && own.length < f.loadNodeIds.length && L('kanalda başka türden yük var', 'another kind of load on the channel'),
    !alone && own.length > 3 && L(`${own.length} modül, en çok 3`, `${own.length} modules, at most 3`),
  ].filter(Boolean)
  const channel = Number(f.slot.group.replace(/\D/g, ''))
  return problems.length
    ? [finding('error', 'R621', L(`${nameOf(p, f.sourceNodeId)} ${channel}. kanal: ${own.map(id => nameOf(p, id)).join(', ')} beslemesi kurala uymuyor (${problems.join(', ')}).`, `${nameOf(p, f.sourceNodeId)} channel ${channel}: the supply of ${own.map(id => nameOf(p, id)).join(', ')} breaks the rule (${problems.join(', ')}).`), [f.sourceNodeId, ...f.loadNodeIds], f.wireIds)]
    : []
})

/** R715: a PCM, PH or Servo Hub takes its commands from the roboRIO's own CAN bus. The 2027 text is not published. */
const ownBus: Rule = ({ project: p, nets, L }) => isPreview(p) ? [] : p.nodes.filter((n) => {
  const role = roleOf(p, n.id)
  if ((role !== 'pneumatics' && role !== 'servo_power') || !defOf(p, n.id)!.ports.some(x => x.id === 'can_h_1')) return false
  const roots = nets.ports(nets.of([n.id, 'can_h_1'])).map(r => roleOf(p, r[0]))
  return roots.includes('can_bridge') && !roots.includes('controller')
}).map(n => finding('error', 'R715', L(`${nameOf(p, n.id)} CANivore hattında; roboRIO'nun kendi CAN hattına bağlı olmalı.`, `${nameOf(p, n.id)} is on a CANivore bus; it must be on the roboRIO's own CAN bus.`), [n.id]))

/** The header or channel a servo's signal lead is on, with the supply pins that belong to it. */
interface Header { at: PortRef; pos: string; neg: string }
const headersOf = (p: Project, nets: Nets, servo: string): Header[] => [
  ...reach(p, nets, [servo, 'sig'], 'controller', /^pwm\d+$/).map(at => ({ at, pos: `${at[1]}_6v`, neg: `${at[1]}_gnd` })),
  ...reach(p, nets, [servo, 'sig'], 'servo_power', /^servo\d+$/).map(at => ({ at, pos: `${at[1]}_pos`, neg: `${at[1]}_neg` })),
]
const servoSupply = (p: Project, nets: Nets, servo: string): PortRef[] => [
  ...reach(p, nets, [servo, 'pos'], 'controller', /^pwm\d+_6v$/),
  ...reach(p, nets, [servo, 'pos'], 'servo_power', /^servo\d+_pos$/),
]

const servos: Rule = ({ project: p, nets, L }) => byRole(p, 'servo').flatMap(({ id }) => {
  const name = nameOf(p, id)
  if (!servoSupply(p, nets, id).length) {
    // A Systemcore has no 6 V pins, so there the header is no option.
    const rio = controllerName(p) === 'Systemcore' ? '' : L('roboRIO PWM başlığından, ', 'a roboRIO PWM header, ')
    return [finding('error', 'R506', L(`${name} 6V ucu yalnız ${rio}Servo Hub'dan ya da Servo Power Module'den beslenebilir.`, `The 6V lead of ${name} may be fed only from ${rio}a Servo Hub or a Servo Power Module.`), [id])]
  }
  const plugged = headersOf(p, nets, id).some(h => joined(nets, [id, 'pos'], [h.at[0], h.pos]) && joined(nets, [id, 'neg'], [h.at[0], h.neg]))
  return plugged
    ? []
    : [finding('error', PRACTICE, L(`${name} S, 6V ve GND uçlarının üçü de aynı PWM başlığında ya da servo kanalında olmalı (tek fiş).`, `S, 6V and GND of ${name} must all be on the same PWM header or servo channel (one plug).`), [id])]
})

/** Servos on the roboRIO's 6 V rail, all stalled, against what it gives. */
const servoCurrent: Rule = ({ project: p, nets, L }) => byRole(p, 'controller').flatMap(({ id }) => {
  const mine = byRole(p, 'servo').filter(s => reach(p, nets, [s.id, 'pos'], 'controller', /^pwm\d+_6v$/).some(r => r[0] === id))
  const amps = Math.round(mine.reduce((s, n) => s + (catalog[n.device]!.stallAmps ?? 0), 0) * 10) / 10
  if (amps <= RIO_SERVO_AMPS) return []
  const a = (x: number) => String(x).replace('.', L(',', '.'))
  return [finding('warning', 'R501', L(`${mine.map(n => nameOf(p, n.id)).join(', ')} sıkışınca toplam ${a(amps)}A çeker; roboRIO 6V hattı en çok ${a(RIO_SERVO_AMPS)}A verir. Servoları bir Servo Hub'a ya da Servo Power Module'e taşı.`, `${mine.map(n => nameOf(p, n.id)).join(', ')} draw ${a(amps)} A in total when stalled; the roboRIO 6V rail gives at most ${a(RIO_SERVO_AMPS)} A. Move the servos to a Servo Hub or Servo Power Module.`), [...mine.map(n => n.id), id])]
})

/** A Servo Power Module only passes a signal on: each used output needs its input on a controller PWM (Systemcore: Smart I/O) port. */
const servoInputs: Rule = ({ project: p, nets, L }: Ctx) => byRole(p, 'servo_power').flatMap(({ id }) => {
  const header = controllerName(p) === 'Systemcore' ? 'Smart I/O' : 'PWM'
  const channels = defOf(p, id)!.ports.flatMap(x => /^in(\d+)$/.exec(x.id)?.[1] ?? [])
  return channels.filter(n => nets.ports(nets.of([id, `servo${n}`])).some(r => roleOf(p, r[0]) === 'servo')
    && !(reach(p, nets, [id, `in${n}`], 'controller', /^(pwm|io)\d+$/).length && reach(p, nets, [id, `in${n}_gnd`], 'controller', /_gnd$/).length))
    .map(n => finding('error', isPreview(p) ? previewTag(L) : 'R712', L(`${nameOf(p, id)} IN${n} girişinin S ve GND uçlarını ${controllerName(p)} ${header} portuna bağla; OUT${n} çıkışındaki servo sinyalini oradan alır.`, `Connect S and GND of input IN${n} on ${nameOf(p, id)} to a ${controllerName(p)} ${header} port; the servo on OUT${n} gets its signal from there.`), [id]))
})

export const actuatorRules: Rule[] = [compressors, pressure, solenoids, moduleBreaker, ownBus, servos, servoCurrent, servoInputs]
