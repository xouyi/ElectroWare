import { expect, test } from 'bun:test'
import { addWire, parseProject } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { catalog } from '../catalog'
import { deviceRobot } from '../catalog/testProject'
import { BROWNOUT_VOLTS, DEFAULT_BATTERY, estimatePower, ohmsPerMetre } from './estimate'
import { dropWire, referenceRobot, setSlot } from './fixtures'

const NO_ROUTES = new Map()
/** Every wire measured at one metre, so the numbers below can be worked out by hand. */
const metre = (p: Project): Project => ({ ...p, wires: p.wires.map(w => ({ ...w, lengthMm: 1000 })) })
const patch = (p: Project, id: string, n: Partial<ProjectNode>): Project => ({ ...p, nodes: p.nodes.map(x => (x.id === id ? { ...x, ...n } : x)) })
const robot = () => {
  const p = metre(referenceRobot())
  return { ...p, nodes: p.nodes.map(n => (n.id === 'kr1' ? { ...n, supplyAmps: 40 } : n.id === 'sm1' ? { ...n, supplyAmps: 20 } : n)), battery: { volts: 12.5, milliohms: 20, otherAmps: 0 } }
}
const between = (p: Project, a: PortRef, b: PortRef) => p.wires.find(w => [w.from, w.to].every(r => [a, b].some(x => x[0] === r[0] && x[1] === r[1])))!.id

test('copper resistance matches the published AWG table (20 °C)', () => {
  // HyperPhysics wire gauge table, ohms per 1000 ft.
  for (const [awg, per1000ft] of [[6, 0.3951], [12, 1.588], [18, 6.385], [22, 16.14]] as const) {
    expect(Math.abs(ohmsPerMetre(awg) * 304.8 / per1000ft - 1)).toBeLessThan(0.01)
  }
})

test('battery sag is the total current through the internal resistance, and the main wires come off after it', () => {
  const e = estimatePower(robot(), NO_ROUTES)
  expect(e.totalAmps).toBe(60)
  expect(e.batteryVolts).toBeCloseTo(12.5 - 60 * 0.02, 6)
  expect(e.pdVolts).toBeCloseTo(12.5 - 60 * (0.02 + 3 * ohmsPerMetre(6)), 6)
})

test('a motor loses its own current through both of its wires', () => {
  const p = robot()
  const e = estimatePower(p, NO_ROUTES)
  const kr = e.motors.find(m => m.id === 'kr1')!
  const awg = p.wires.find(w => w.id === between(p, ['pdh', 'ch00_pos'], ['kr1', 'pos']))!.awg
  expect(kr.dropVolts).toBeCloseTo(2 * 40 * ohmsPerMetre(awg), 6)
  expect(kr.volts).toBeCloseTo(e.pdVolts! - kr.dropVolts, 6)
})

test('wires are listed from the largest drop down, with the main wires carrying everything', () => {
  const p = robot()
  const e = estimatePower(p, NO_ROUTES)
  const drops = e.wires.map(w => w.drop)
  expect(drops).toEqual([...drops].sort((a, b) => b - a))
  expect(e.wires.find(w => w.id === between(p, ['bat', 'pos'], ['brk', 'batt']))!.amps).toBe(60)
  expect(e.wires.find(w => w.id === between(p, ['pdh', 'ch00_neg'], ['kr1', 'neg']))!.amps).toBe(40)
})

test('an unset limit counts as the breaker on the channel, at most 40 A; an idle motor counts nothing', () => {
  const unset = patch(robot(), 'kr1', { supplyAmps: undefined })
  const amps = (p: Project) => estimatePower(p, NO_ROUTES).motors.find(m => m.id === 'kr1')!.amps
  expect(amps(setSlot(unset, 'pdh', 'ch00', 30))).toBe(30)
  expect(amps(setSlot(unset, 'pdh', 'ch00', undefined))).toBe(40)
  const idle = estimatePower(patch(robot(), 'kr1', { idle: true }), NO_ROUTES)
  expect(idle.totalAmps).toBe(20)
  expect(idle.motors.find(m => m.id === 'kr1')).toMatchObject({ amps: 40, idle: true, dropVolts: 0 })
})

test('the verdict turns at the recovery and the brownout voltage, and maxAmps is the current that reaches it', () => {
  const at = (volts: number) => estimatePower({ ...robot(), battery: { volts, milliohms: 20, otherAmps: 0 } }, NO_ROUTES)
  expect(at(12.5).verdict).toBe('ok')
  expect(at(8.7).verdict).toBe('tight')
  expect(at(7).verdict).toBe('brownout')
  const e = at(12.5)
  expect(12.5 - e.maxAmps! * (12.5 - e.pdVolts!) / e.totalAmps).toBeCloseTo(BROWNOUT_VOLTS, 6)
})

test('the shared limit that avoids a brownout really does', () => {
  const p = { ...robot(), battery: { volts: 9, milliohms: 40, otherAmps: 5 } }
  const e = estimatePower(p, NO_ROUTES)
  expect(e.verdict).toBe('brownout')
  const set = (n: number) => estimatePower({ ...p, nodes: p.nodes.map(x => ({ ...x, supplyAmps: x.id === 'kr1' || x.id === 'sm1' ? n : undefined })) }, NO_ROUTES).verdict
  expect(set(e.safeLimit!)).not.toBe('brownout')
  expect(set(e.safeLimit! + 1)).toBe('brownout')
})

test('voltage never goes below zero', () => {
  const e = estimatePower({ ...robot(), battery: { volts: 12, milliohms: 200, otherAmps: 100 } }, NO_ROUTES)
  expect([e.batteryVolts, e.pdVolts, ...e.motors.map(m => m.volts)]).toEqual([0, 0, 0, 0])
})

test('without a complete main path there is no voltage, and a motor missing a lead is not counted', () => {
  const cut = estimatePower(dropWire(robot(), ['bat', 'neg'], ['pdh', 'main_neg']), NO_ROUTES)
  expect(cut.pdVolts).toBeUndefined()
  expect(cut.verdict).toBeUndefined()
  const half = estimatePower(dropWire(robot(), ['pdh', 'ch00_neg'], ['kr1', 'neg']), NO_ROUTES)
  expect(half.motors.find(m => m.id === 'kr1')!.fed).toBe(false)
  expect(half.totalAmps).toBe(20)
})

test('current is followed through a splice', () => {
  let p = dropWire(robot(), ['pdh', 'ch00_pos'], ['kr1', 'pos'])
  p = { ...p, nodes: [...p.nodes, { id: 'wg', device: 'wago_221_613', x: 40, y: 40, rotation: 0 }] }
  p = addWire(p, ['pdh', 'ch00_pos'], ['wg', 'p1'], false)
  p = metre(addWire(p, ['wg', 'p2'], ['kr1', 'pos'], false))
  const e = estimatePower(p, NO_ROUTES)
  for (const id of [between(p, ['pdh', 'ch00_pos'], ['wg', 'p1']), between(p, ['wg', 'p2'], ['kr1', 'pos'])]) {
    expect(e.wires.find(w => w.id === id)!.amps).toBe(40)
  }
})

test('defaults apply until the battery is set', () => {
  const { battery: _, ...p } = robot() as Project
  const e = estimatePower(p, NO_ROUTES)
  expect(e.totalAmps).toBe(60 + DEFAULT_BATTERY.otherAmps)
})

test('the new fields survive saving, and nonsense is refused', () => {
  const p = robot()
  const raw = () => JSON.parse(JSON.stringify(p))
  expect(parseProject(raw())).toEqual(raw())
  const bad: ((q: any) => void)[] = [
    (q) => { q.nodes[0].supplyAmps = -1 }, (q) => { q.nodes[0].supplyAmps = '40' }, (q) => { q.nodes[0].idle = 1 },
    (q) => { q.wires[0].lengthMm = 0 }, (q) => { q.wires[0].lengthMm = 1e9 },
    (q) => { q.battery = null }, (q) => { q.battery.volts = 48 }, (q) => { q.battery.milliohms = 0 }, (q) => { delete q.battery.otherAmps },
  ]
  for (const f of bad) {
    const q = raw()
    f(q)
    expect(() => parseProject(q)).toThrow()
  }
})

test('every motor controller and power distribution board in the catalog is understood', () => {
  for (const id of Object.keys(catalog).filter(id => ['pd', 'motor_controller'].includes(catalog[id]!.role ?? ''))) {
    const e = estimatePower(deviceRobot(id), NO_ROUTES)
    expect(e.pdVolts, id).toBeDefined()
    if (catalog[id]!.role === 'motor_controller') expect(e.motors.some(m => m.fed), id).toBe(true)
  }
})
