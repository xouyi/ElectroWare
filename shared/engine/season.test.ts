import { describe, expect, test } from 'bun:test'
import { catalog } from '../catalog'
import { deviceRobot } from '../catalog/testProject'
import { parseProject } from '../project'
import type { Project, Ruleset } from '../project'
import { checklist } from '../sheets'
import { referenceRobot } from './fixtures'
import { MAX_MOTORS_2027, manualChecks2027 } from './rules/season'
import { systemcoreRobot } from './systemcoreFixtures'
import { validate } from './validate'

const PREVIEW = '2027 önizlemesi'
const as = (p: Project, ruleset: Ruleset): Project => ({ ...p, ruleset })
/** `n` loose parts of one device next to a passing 2027 robot. */
const withParts = (device: string, n: number) => {
  const p = systemcoreRobot()
  return { ...p, nodes: [...p.nodes, ...Array.from({ length: n }, (_, i) => ({ id: `x${i}`, device, x: 200 + i * 20, y: 0, rotation: 0 as const, canId: 20 + i }))] }
}
const overLimit = (p: Project) => validate(p).filter(f => f.message.includes(`en çok ${MAX_MOTORS_2027} motor`))

describe('season of a project', () => {
  test('is kept when saved; an unknown or missing one is read as 2026', () => {
    const p = systemcoreRobot()
    expect(parseProject(JSON.parse(JSON.stringify(p))).ruleset).toBe('2027')
    expect(parseProject({ ...p, ruleset: '2031' }).ruleset).toBe('2026')
    expect(parseProject({ ...p, ruleset: undefined }).ruleset).toBe('2026')
  })
  test('a roboRIO passes in 2026 and is an error in 2027', () => {
    expect(validate(as(referenceRobot(), '2026'))).toEqual([])
    const f = validate(as(referenceRobot(), '2027'))
    expect(f.map(x => [x.severity, x.rule])).toEqual([['error', PREVIEW]])
    expect(catalog[referenceRobot().nodes.find(n => n.id === f[0]!.nodeIds[0])!.device]!.id).toBe('roborio')
  })
  test('with no controller the message names the one the season asks for', () => {
    const bare = { ...referenceRobot(), nodes: referenceRobot().nodes.filter(n => n.device !== 'roborio'), wires: [] }
    const missing = (r: Ruleset) => validate(as(bare, r)).find(f => f.rule.startsWith('R701'))!
    expect(missing('2026').message).toContain('roboRIO yok')
    expect(missing('2027')).toMatchObject({ rule: 'R701 (2026)', message: expect.stringContaining('Systemcore yok') })
  })
  test('a 2026 rule number in a 2027 project says so', () => {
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
  test('controllers without a motor do not count, and 2026 has no limit', () => {
    expect(overLimit(withParts('spark_max', 30))).toEqual([])
    expect(overLimit(as(withParts('kraken_x60', 30), '2026'))).toEqual([])
  })
})

test('parts new in 2027 get a notice in a 2026 project only', () => {
  const fresh = Object.values(catalog).filter(d => d.legalFrom === 2027 && d.role !== 'controller')
  for (const d of fresh) {
    const notice = (r: Ruleset) => validate(as(deviceRobot(d.id), r)).filter(f => f.message.includes('2027 sezonu için onaylandı'))
    expect({ id: d.id, y2026: notice('2026').map(f => f.severity), y2027: notice('2027') }).toEqual({ id: d.id, y2026: ['warning'], y2027: [] })
  }
})

test('the printed checklist lists what a drawing cannot show, for 2027 only', () => {
  const items = (r: Ruleset) => checklist(as(systemcoreRobot(), r)).flatMap(g => g.items)
  const eye = manualChecks2027(tr => tr)
  expect(items('2027')).toEqual(expect.arrayContaining(eye))
  expect(items('2026').filter(i => eye.includes(i))).toEqual([])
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
    expect(validate(cut).find(f => f.rule === 'R703')!.message).toContain(`radyonun ${port} portuna`)
  }
})
