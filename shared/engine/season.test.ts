import { describe, expect, test } from 'bun:test'
import { baseRobot, deviceRobot } from '../catalog/testProject'
import { addWire, parseProject } from '../project'
import type { Project } from '../project'
import { checklist } from '../sheets'
import { MAX_MOTORS_2027, manualChecks2027 } from './rules/season'
import { systemcoreRobot } from './systemcoreFixtures'
import { validate } from './validate'

const PREVIEW = '2027 önizlemesi'
/** `n` loose parts of one device next to a passing 2027 robot. */
const withParts = (device: string, n: number) => {
  const p = systemcoreRobot()
  return { ...p, nodes: [...p.nodes, ...Array.from({ length: n }, (_, i) => ({ id: `x${i}`, device, x: 200 + i * 20, y: 0, rotation: 0 as const, canId: 20 + i }))] }
}
const overLimit = (p: Project) => validate(p).filter(f => f.message.includes(`en çok ${MAX_MOTORS_2027} motor`))

describe('season of a project', () => {
  test('is 2027 whatever season the file was saved for', () => {
    const p = systemcoreRobot()
    for (const ruleset of ['2026', '2027', '2031', undefined]) expect(parseProject({ ...p, ruleset })).toEqual(p)
  })
  test('a robot saved with a roboRIO still opens and gets one error for it', () => {
    const old = parseProject(JSON.parse(JSON.stringify({ ...baseRobot(false, 'roborio'), ruleset: '2026' })))
    const f = validate(old)
    expect(f.map(x => [x.severity, x.rule, x.nodeIds])).toEqual([['error', PREVIEW, ['rio']]])
    expect(f[0]!.message).toContain('Systemcore')
  })
  test('with no controller the message asks for a Systemcore', () => {
    const p = systemcoreRobot()
    expect(validate({ ...p, nodes: p.nodes.filter(n => n.device !== 'systemcore'), wires: [] }).find(f => f.rule === 'R701 (2026)')!.message).toContain('Systemcore yok')
  })
  test('a rule taken over from the 2026 manual says so', () => {
    const p = { ...systemcoreRobot(), nodes: systemcoreRobot().nodes.filter(n => n.device !== 'radio') }
    const rules = validate({ ...p, wires: p.wires.filter(w => w.from[0] !== 'radio' && w.to[0] !== 'radio') }).map(f => f.rule)
    expect(rules).toContain('R702 (2026)')
    expect(rules.filter(r => /^R\d+$/.test(r))).toEqual([])
  })
})

describe('18 motors', () => {
  // The robot has a Kraken (motor and controller in one) and a NEO: two motors.
  test('the limit itself is fine, one more is an error', () => {
    expect(overLimit(withParts('kraken_x60', MAX_MOTORS_2027 - 2))).toEqual([])
    const f = overLimit(withParts('kraken_x60', MAX_MOTORS_2027 - 1))
    expect(f.map(x => [x.severity, x.rule, x.nodeIds.length])).toEqual([['error', PREVIEW, MAX_MOTORS_2027 + 1]])
  })
  test('controllers without a motor do not count', () => {
    expect(overLimit(withParts('spark_max', 30))).toEqual([])
  })
})

test('two radios break R702', () => {
  const f = validate(withParts('radio', 1)).filter(x => x.rule === 'R702 (2026)')
  expect(f.map(x => [x.severity, x.nodeIds])).toEqual([['error', ['radio', 'x0']]])
})

test('a motor controller on the switched channel of a PDH breaks R504', () => {
  let p = systemcoreRobot()
  p = { ...p, wires: p.wires.filter(w => !['ch01_pos', 'ch01_neg'].includes(w.from[1])), nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, slots: { ...n.slots, ch23: 10 } } : n)) }
  p = addWire(p, ['pdh', 'ch23_pos'], ['sm1', 'pos'], true)
  expect(validate(p).filter(x => x.rule === 'R504 (2026)').map(x => x.nodeIds)).toEqual([['sm1', 'pdh']])
})

test('the 20 AWG lead of a Systemcore is fine behind a 10 A breaker, a thinner one is not', () => {
  const p = baseRobot(false, 'systemcore', 'pdp2')
  const at = (awg: number) => validate({ ...p, wires: p.wires.map(w => (w.to[0] === 'rio' && w.to[1] === 'pos' ? { ...w, awg } : w)) }).map(f => f.rule)
  expect(at(20)).toEqual([])
  expect(at(22)).toEqual(['R622 (2026)'])
})

test('the printed checklist lists what a drawing cannot show', () => {
  expect(checklist(systemcoreRobot()).flatMap(g => g.items)).toEqual(expect.arrayContaining(manualChecks2027(tr => tr)))
})

describe('brushed motors', () => {
  const on = (controller: string, motor: string) => {
    const p = deviceRobot(motor, controller)
    return validate(p).filter(f => f.severity === 'error').map(f => f.message)
  }
  test('a CIM runs from a brushed controller or from A and B of a SPARK MAX', () => {
    expect(on('koors40_can', 'cim')).toEqual([])
    expect(on('spark_max', 'cim')).toEqual([])
    const p = deviceRobot('cim', 'spark_max')
    const onC = { ...p, wires: p.wires.map(w => (w.from[0] === 'ctl' && w.from[1] === 'b' ? { ...w, from: ['ctl', 'c'] as [string, string] } : w)) }
    expect(validate(onC).filter(f => f.severity === 'error').map(f => f.message)).toEqual([expect.stringContaining('A ve B uçlarına')])
  })
  test('one lead left off is an error; a brushless motor on a brushed controller too', () => {
    const p = deviceRobot('cim', 'koors40_can')
    const loose = { ...p, wires: p.wires.filter(w => w.from[1] !== 'm_neg' && w.to[1] !== 'm_neg') }
    expect(validate(loose).some(f => f.severity === 'error' && f.message.includes('M+ ve M−'))).toBe(true)
    const q = { ...p, nodes: p.nodes.map(n => (n.device === 'cim' ? { ...n, device: 'neo' } : n)), wires: p.wires.map(w => (w.to[1] === 'm_pos' ? { ...w, to: [w.to[0], 'a'] as [string, string] } : w.to[1] === 'm_neg' ? { ...w, to: [w.to[0], 'b'] as [string, string] } : w)) }
    expect(validate(q).some(f => f.severity === 'error' && f.message.includes('yalnız fırçalı motor sürer'))).toBe(true)
  })
})

test('radio messages name the port as printed on the radio in use', () => {
  for (const [device, port] of [['radio', 'RIO'], ['radio_v2', 'ROBOT']] as const) {
    const p = deviceRobot(device)
    const cut = { ...p, wires: p.wires.filter(w => w.to[1] !== 'rio' && w.from[1] !== 'rio') }
    expect(validate(cut).find(f => f.rule === 'R703 (2026)')!.message).toContain(`radyonun ${port} portuna`)
  }
})
