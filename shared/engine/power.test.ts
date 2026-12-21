import { expect, test } from 'bun:test'
import { addWire, emptyProject, removeNode } from '../project'
import type { Project } from '../project'
import { dropWire, referenceRobot, setSlot, setWire } from './fixtures'
import { validate } from './validate'

const rules = (p: Project) => validate(p).map(f => f.rule)
const withWago = (p: Project, id: string): Project =>
  ({ ...p, nodes: [...p.nodes, { id, device: 'wago', x: 40, y: 40, rotation: 0 }] })

test('reference robot has no findings', () => { expect(validate(referenceRobot())).toEqual([]) })
test('empty project reports a missing battery and does not throw', () => {
  expect(rules(emptyProject())).toContain('R601')
})
test('roboRIO on a 40A breaker fails R615', () => {
  expect(rules(setSlot(referenceRobot(), 'pdh', 'ch20', 20))).toContain('R615')
})
test('roboRIO on the switched channel fails R615', () => {
  let p = dropWire(referenceRobot(), ['pdh', 'ch20_pos'], ['rio', 'pos'])
  p = dropWire(p, ['pdh', 'ch20_neg'], ['rio', 'neg'])
  p = setSlot(setSlot(p, 'pdh', 'ch20', undefined), 'pdh', 'ch23', 10)
  p = addWire(p, ['pdh', 'ch23_pos'], ['rio', 'pos'], true)
  expect(rules(p)).toEqual(['R615'])
})
test('wired channel without a breaker is an error', () => {
  const f = validate(setSlot(referenceRobot(), 'pdh', 'ch00', undefined))
  expect(f.some(x => x.severity === 'error' && x.nodeIds.includes('kr1'))).toBe(true)
})
test('two motor controllers on one breaker fail R621', () => {
  let p = withWago(withWago(referenceRobot(), 'wp'), 'wn')
  for (const s of ['pos', 'neg']) {
    p = dropWire(p, ['pdh', `ch00_${s}`], ['kr1', s])
    p = dropWire(p, ['pdh', `ch01_${s}`], ['sm1', s])
    const w = s === 'pos' ? 'wp' : 'wn'
    p = addWire(p, ['pdh', `ch00_${s}`], [w, 'p1'], false)
    p = addWire(p, [w, 'p2'], ['kr1', s], false)
    p = addWire(p, [w, 'p3'], ['sm1', s], false)
  }
  p = setSlot(p, 'pdh', 'ch01', undefined)
  expect(rules(p)).toEqual(['R621'])
})
test('14 AWG on a 40A breaker fails R622', () => {
  expect(rules(setWire(referenceRobot(), ['pdh', 'ch00_pos'], ['kr1', 'pos'], { awg: 14 }))).toContain('R622')
})
test('black positive wire fails R624', () => {
  expect(rules(setWire(referenceRobot(), ['pdh', 'ch00_pos'], ['kr1', 'pos'], { color: 'black' }))).toContain('R624')
})
test('thin main wire fails R609', () => {
  expect(rules(setWire(referenceRobot(), ['bat', 'pos'], ['brk', 'batt'], { awg: 12 }))).toContain('R609')
})
test('load wired to the PD main input fails R610', () => {
  let p = withWago(referenceRobot(), 'wm')
  p = dropWire(p, ['brk', 'aux'], ['pdh', 'main_pos'])
  p = dropWire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
  p = addWire(p, ['brk', 'aux'], ['wm', 'p1'], false)
  p = addWire(p, ['wm', 'p2'], ['pdh', 'main_pos'], false)
  p = addWire(p, ['wm', 'p3'], ['kr1', 'pos'], false)
  expect(rules(p)).toContain('R610')
})
test('missing RSL fails R709', () => { expect(rules(removeNode(referenceRobot(), 'rsl'))).toContain('R709') })
test('controller without a motor is a warning', () => {
  const f = validate(removeNode(referenceRobot(), 'neo1'))
  expect(f.every(x => x.severity === 'warning')).toBe(true)
  expect(f.length).toBe(1)
})
