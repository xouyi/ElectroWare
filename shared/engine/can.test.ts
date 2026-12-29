import { expect, test } from 'bun:test'
import { translator } from '../i18n'
import { addWire, emptyProject, removeNode } from '../project'
import type { PortRef, Project } from '../project'
import { dropWire, referenceRobot } from './fixtures'
import { buildNets } from './nets'
import { canRules } from './rules/can'
import { validate } from './validate'

/** CAN rules only, so unpowered test devices do not add power findings. */
const can = (p: Project) => canRules.flatMap(r => r({ project: p, nets: buildNets(p), feeds: [], L: translator('tr') }))
const add = (p: Project, ...nodes: [string, string][]): Project =>
  ({ ...p, nodes: [...p.nodes, ...nodes.map(([id, device], i) => ({ id, device, x: 100 + i * 10, y: 60, rotation: 0 as const, canId: 20 + i }))] })
const wire = (p: Project, a: PortRef, b: PortRef) => addWire(p, a, b, false)

test('reference robot has no CAN findings', () => { expect(can(referenceRobot())).toEqual([]) })

test('CAN devices with no CAN wire at all are each reported off the chain', () => {
  const p = referenceRobot()
  const bare = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => /^can_/.test(r[1]))) }
  const f = can(bare).filter(x => x.severity === 'error' && x.message.includes('CAN zincirine bağlı değil'))
  expect(f.map(x => x.nodeIds[0]).sort()).toEqual(['kr1', 'sm1'])
  expect(can(bare).some(x => x.severity === 'warning' && x.nodeIds[0] === 'pdh')).toBe(true)
})

test('a project with no CAN device gives no CAN finding', () => {
  expect(can({ ...emptyProject(), nodes: [{ id: 'rio', device: 'systemcore', x: 0, y: 0, rotation: 0 }] })).toEqual([])
})

test('CAN devices without a roboRIO give one error, R701, and no CAN duplicate', () => {
  const p = removeNode(referenceRobot(), 'rio')
  expect(can(p)).toEqual([])
  expect(validate(p).filter(x => x.rule !== 'R709 (2026)').map(x => [x.severity, x.rule])).toEqual([['error', 'R701 (2026)']])
})

test('a terminated device with a device chained past it is an error', () => {
  let p = add(referenceRobot(), ['cc', 'cancoder'])
  p = wire(wire(p, ['pdh', 'can_h_2'], ['cc', 'can_h_1']), ['pdh', 'can_l_2'], ['cc', 'can_l_1'])
  const f = can(p)
  expect(f).toHaveLength(1)
  expect(f[0]).toMatchObject({ severity: 'error', rule: 'iyi-uygulama', nodeIds: ['pdh'] })
})

test('devices on a bus without a CAN id give one warning listing them', () => {
  const p = referenceRobot()
  const f = can({ ...p, nodes: p.nodes.map(n => (n.id === 'kr1' || n.id === 'sm1' ? { ...n, canId: undefined } : n)) })
  expect(f).toHaveLength(1)
  expect(f[0]).toMatchObject({ severity: 'warning', rule: 'iyi-uygulama' })
  expect(f[0]!.nodeIds.sort()).toEqual(['kr1', 'sm1'])
})

test('device missing from the chain is an error naming that device', () => {
  // Cut sm1 off the splices; the PDH hangs behind it and drops off the bus too.
  let p = referenceRobot()
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) p = dropWire(p, [w, 'p3'], ['sm1', `can_${s}_1`])
  const f = can(p)
  expect(f.filter(x => x.nodeIds.includes('sm1'))).toHaveLength(1)
  expect(f.filter(x => x.nodeIds.includes('sm1'))[0]!.severity).toBe('error')
  expect(f.filter(x => x.nodeIds.includes('pdh')).length).toBeGreaterThan(0)
  expect(f.some(x => x.nodeIds.includes('kr1'))).toBe(false)
})

test('swapped H and L is an error', () => {
  const p = wire(dropWire(referenceRobot(), ['wh', 'p2'], ['kr1', 'can_h_1']), ['wh', 'p2'], ['kr1', 'can_l_2'])
  const f = can(p)
  expect(f.some(x => x.severity === 'error' && x.nodeIds.includes('kr1') && x.nodeIds.includes('wh'))).toBe(true)
})

test('PDH termination switched off leaves one terminator: error', () => {
  const p = referenceRobot()
  const f = can({ ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) })
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('error')
  expect(f[0]!.nodeIds).toEqual(['rio'])
})

test('adding a terminator part to a terminated bus: error (three terminators)', () => {
  let p = add(referenceRobot(), ['t1', 'can_terminator'])
  p = wire(wire(p, ['pdh', 'can_h_2'], ['t1', 'can_h']), ['pdh', 'can_l_2'], ['t1', 'can_l'])
  const f = can(p)
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('error')
  expect(f[0]!.nodeIds.sort()).toEqual(['pdh', 'rio', 't1'])
})

test('a mid-chain splice with a single-device stub is not a star', () => {
  // rio -> pdh -> wago(stub kr1) -> sm1 -> pg1: arms {rio, pdh}, {kr1}, {sm1, pg1}.
  let p = referenceRobot()
  p = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => /^can_/.test(r[1]) || r[0] === 'wh' || r[0] === 'wl')) }
  p = add(p, ['pg1', 'pigeon2'])
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) {
    p = wire(p, ['rio', `can_${s}_s0`], ['pdh', `can_${s}_1`])
    p = wire(p, ['pdh', `can_${s}_2`], [w, 'p1'])
    p = wire(p, [w, 'p2'], ['kr1', `can_${s}_1`])
    p = wire(p, [w, 'p3'], ['sm1', `can_${s}_1`])
    p = wire(p, ['sm1', `can_${s}_2`], ['pg1', `can_${s}_1`])
  }
  p = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
  p = add(p, ['t1', 'can_terminator'])
  p = wire(wire(p, ['pg1', 'can_h_2'], ['t1', 'can_h']), ['pg1', 'can_l_2'], ['t1', 'can_l'])
  expect(can(p)).toEqual([])
})

test('branching the bus into two multi-device arms at a wago is a warning', () => {
  // sm1 -> wx -> {pdh -> pg3, pg1 -> pg2}: two downstream arms of two devices each.
  let p = add(referenceRobot(), ['pg1', 'pigeon2'], ['pg2', 'pigeon2'], ['pg3', 'pigeon2'], ['wxh', 'wago'], ['wxl', 'wago'])
  for (const [w, s] of [['wxh', 'h'], ['wxl', 'l']] as const) {
    p = dropWire(p, ['sm1', `can_${s}_2`], ['pdh', `can_${s}_1`])
    p = wire(p, ['sm1', `can_${s}_2`], [w, 'p1'])
    p = wire(p, [w, 'p2'], ['pdh', `can_${s}_1`])
    p = wire(p, [w, 'p3'], ['pg1', `can_${s}_1`])
    p = wire(p, ['pg1', `can_${s}_2`], ['pg2', `can_${s}_1`])
    p = wire(p, ['pdh', `can_${s}_2`], ['pg3', `can_${s}_1`])
  }
  // pg3 hangs past the terminated PDH: that is the position error, not the subject here.
  const f = can(p).filter(x => x.severity === 'warning')
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('warning')
  expect(f[0]!.nodeIds).toEqual(['wxh'])
})

test('duplicate CAN id among the same device type is a warning', () => {
  const p = referenceRobot()
  const two = add(p, ['kr2', 'kraken_x60'])
  const f = can({ ...two, nodes: two.nodes.map(n => (n.id === 'kr2' ? { ...n, canId: 10 } : n)) }).filter(x => x.severity === 'warning')
  expect(f).toHaveLength(1)
  expect(f[0]!.nodeIds.sort()).toEqual(['kr1', 'kr2'])
})

test('validate still returns nothing for the reference robot', () => { expect(validate(referenceRobot())).toEqual([]) })

test('a terminator on a WAGO stub in the middle of the bus is an error', () => {
  // rio (terminated) -> kr1 -> splice(+t1) -> sm1 -> pg1 -> pdh (termination off): t1 hangs off the middle of the bus.
  let p = add(referenceRobot(), ['pg1', 'pigeon2'], ['t1', 'can_terminator'])
  p = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => /^can_/.test(r[1]) || r[0] === 'wh' || r[0] === 'wl')) }
  p = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) {
    p = wire(p, ['rio', `can_${s}_s0`], ['kr1', `can_${s}_1`])
    p = wire(p, ['kr1', `can_${s}_2`], [w, 'p1'])
    p = wire(p, [w, 'p2'], ['t1', `can_${s}`])
    p = wire(p, [w, 'p3'], ['sm1', `can_${s}_1`])
    p = wire(p, ['sm1', `can_${s}_2`], ['pg1', `can_${s}_1`])
    p = wire(p, ['pg1', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  const f = can(p)
  expect(f.map(x => [x.severity, x.nodeIds])).toEqual([['error', ['t1']]])
  expect(f[0]!.message).toContain('ortasında')
})

test('a PDH off the CAN chain is only a warning about telemetry; other devices stay errors', () => {
  const p = referenceRobot()
  const q = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
  const cut = dropWire(dropWire(q, ['sm1', 'can_h_2'], ['pdh', 'can_h_1']), ['sm1', 'can_l_2'], ['pdh', 'can_l_1'])
  const f = can(cut).filter(x => x.nodeIds.includes('pdh'))
  expect(f.map(x => [x.severity, x.rule])).toEqual([['warning', 'iyi-uygulama']])
  expect(f[0]!.message).toContain('telemetri')
})

test('a terminator next to the roboRIO on one WAGO, with the chain on another arm, is an error', () => {
  // rio (terminated) -> splice {t1, kr1 -> sm1 -> pdh (termination off)}: both terminations at one end, far end open.
  let p = add(referenceRobot(), ['t1', 'can_terminator'])
  p = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => /^can_/.test(r[1]) || r[0] === 'wh' || r[0] === 'wl')) }
  p = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) {
    p = wire(p, ['rio', `can_${s}_s0`], [w, 'p1'])
    p = wire(p, [w, 'p2'], ['t1', `can_${s}`])
    p = wire(p, [w, 'p3'], ['kr1', `can_${s}_1`])
    p = wire(p, ['kr1', `can_${s}_2`], ['sm1', `can_${s}_1`])
    p = wire(p, ['sm1', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  expect(can(p).map(x => [x.severity, x.nodeIds])).toEqual([['error', ['t1']]])
})

test('a terminator on a one-part WAGO stub at the far end is fine', () => {
  // rio -> kr1 -> sm1 -> splice {t1, pdh (termination off)}.
  let p = add(referenceRobot(), ['t1', 'can_terminator'])
  p = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => /^can_/.test(r[1]) || r[0] === 'wh' || r[0] === 'wl')) }
  p = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) {
    p = wire(p, ['rio', `can_${s}_s0`], ['kr1', `can_${s}_1`])
    p = wire(p, ['kr1', `can_${s}_2`], ['sm1', `can_${s}_1`])
    p = wire(p, ['sm1', `can_${s}_2`], [w, 'p1'])
    p = wire(p, [w, 'p2'], ['t1', `can_${s}`])
    p = wire(p, [w, 'p3'], ['pdh', `can_${s}_1`])
  }
  expect(can(p)).toEqual([])
})
