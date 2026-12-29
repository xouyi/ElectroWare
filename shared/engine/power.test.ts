import { expect, test } from 'bun:test'
import { addWire, emptyProject, removeNode } from '../project'
import type { PortRef, Project } from '../project'
import { dropWire, referenceRobot, setSlot, setWire, swerveRobot } from './fixtures'
import { validate } from './validate'
import { baseRobot } from '../catalog/testProject'
import { buildGuide } from '../guide'

const rules = (p: Project) => validate(p).map(f => f.rule)
const withWago = (p: Project, id: string): Project =>
  ({ ...p, nodes: [...p.nodes, { id, device: 'wago_221_613', x: 40, y: 40, rotation: 0 }] })

test('reference robot has no findings', () => { expect(validate(referenceRobot())).toEqual([]) })
test('roboRIO on a 40A breaker fails R615', () => {
  expect(rules(setSlot(referenceRobot(), 'pdh', 'ch20', 20))).toContain('R615 (2026)')
})
test('roboRIO on the switched channel fails R615', () => {
  let p = dropWire(referenceRobot(), ['pdh', 'ch20_pos'], ['rio', 'pos'])
  p = dropWire(p, ['pdh', 'ch20_neg'], ['rio', 'neg'])
  p = setSlot(setSlot(p, 'pdh', 'ch20', undefined), 'pdh', 'ch23', 10)
  p = addWire(p, ['pdh', 'ch23_pos'], ['rio', 'pos'], true)
  expect(rules(p)).toEqual(['R615 (2026)'])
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
  expect(rules(p)).toEqual(['R621 (2026)'])
})
test('14 AWG on a 40A breaker fails R622', () => {
  expect(rules(setWire(referenceRobot(), ['pdh', 'ch00_pos'], ['kr1', 'pos'], { awg: 14 }))).toContain('R622 (2026)')
})
test('black positive wire fails R624', () => {
  expect(rules(setWire(referenceRobot(), ['pdh', 'ch00_pos'], ['kr1', 'pos'], { color: 'black' }))).toContain('R624 (2026)')
})
test('thin main wire fails R609', () => {
  expect(rules(setWire(referenceRobot(), ['bat', 'pos'], ['brk', 'batt'], { awg: 12 }))).toContain('R609 (2026)')
})
test('load wired to the PD main input fails R610', () => {
  let p = withWago(referenceRobot(), 'wm')
  p = dropWire(p, ['brk', 'aux'], ['pdh', 'main_pos'])
  p = dropWire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
  p = addWire(p, ['brk', 'aux'], ['wm', 'p1'], false)
  p = addWire(p, ['wm', 'p2'], ['pdh', 'main_pos'], false)
  p = addWire(p, ['wm', 'p3'], ['kr1', 'pos'], false)
  expect(rules(p)).toContain('R610 (2026)')
})
test('missing RSL fails R709', () => { expect(rules(removeNode(referenceRobot(), 'rsl'))).toContain('R709 (2026)') })
test('controller without a motor is a warning', () => {
  const f = validate(removeNode(referenceRobot(), 'neo1'))
  expect(f.every(x => x.severity === 'warning')).toBe(true)
  expect(f.length).toBe(1)
})

const phaseFindings = (p: Project) => validate(p).filter(x => x.nodeIds.includes('neo1'))
const rewirePhases = (pairs: [string, string, string][]) => {
  let p = referenceRobot()
  for (const ph of ['a', 'b', 'c']) p = dropWire(p, ['sm1', ph], ['neo1', ph])
  for (const [mc, from, to] of pairs) p = addWire(p, [mc, from], ['neo1', to], false)
  return p
}
test('a motor with one phase wired is an error', () => {
  const f = phaseFindings(rewirePhases([['sm1', 'c', 'c']]))
  expect(f).toHaveLength(1)
  expect(f[0]).toMatchObject({ severity: 'error', rule: 'iyi-uygulama' })
})
test('crossed, partial and split phases give three distinct errors', () => {
  const crossed = phaseFindings(rewirePhases([['sm1', 'a', 'b'], ['sm1', 'b', 'a'], ['sm1', 'c', 'c']]))
  const partial = phaseFindings(rewirePhases([['sm1', 'a', 'a'], ['sm1', 'b', 'b']]))
  let split = rewirePhases([])
  split = { ...split, nodes: [...split.nodes, { id: 'sm2', device: 'spark_max', x: 0, y: 90, rotation: 0 }] }
  for (const [mc, ph] of [['sm1', 'a'], ['sm1', 'b'], ['sm2', 'c']] as const) split = addWire(split, [mc, ph], ['neo1', ph], false)
  const msgs = [crossed, partial, phaseFindings(split)].map((f) => {
    expect(f.filter(x => x.severity === 'error')).toHaveLength(1)
    return f.find(x => x.severity === 'error')!.message
  })
  expect(new Set(msgs).size).toBe(3)
})
test('two batteries fail R601', () => {
  const p = referenceRobot()
  expect(rules({ ...p, nodes: [...p.nodes, { id: 'bat2', device: 'battery', x: 0, y: 90, rotation: 0 }] })).toContain('R601 (2026)')
})
test('an unpowered radio fails R616; a radio on 15A fails R617', () => {
  const p = dropWire(dropWire(referenceRobot(), ['pdh', 'ch21_pos'], ['radio', 'pos']), ['pdh', 'ch21_neg'], ['radio', 'neg'])
  expect(rules(p)).toContain('R616 (2026)')
  expect(rules(setSlot(referenceRobot(), 'pdh', 'ch21', 15))).toContain('R617 (2026)')
})
test('two wires on one PDH terminal (imported) fail R618', () => {
  const p = referenceRobot()
  const extra = { id: 'wx', from: ['pdh', 'ch20_pos'] as PortRef, to: ['radio', 'pos'] as PortRef, awg: 18, color: 'red', waypoints: [] }
  expect(rules({ ...p, wires: [...p.wires, extra] })).toContain('R618 (2026)')
})
test('a 50A breaker fails R619; a 20A fuse fails R620', () => {
  expect(rules(setSlot(referenceRobot(), 'pdh', 'ch00', 50))).toContain('R619 (2026)')
  expect(rules(setSlot(referenceRobot(), 'pdh', 'ch20', 20))).toContain('R620 (2026)')
})
test('a red negative wire fails R624 and names the colour in Turkish', () => {
  const f = validate(setWire(referenceRobot(), ['pdh', 'ch00_neg'], ['kr1', 'neg'], { color: 'red' })).filter(x => x.rule === 'R624 (2026)')
  expect(f).toHaveLength(1)
  expect(f[0]!.message).toContain('kırmızı')
  expect(f[0]!.message).not.toContain('red')
})
test('reversed polarity is an error', () => {
  let p = dropWire(dropWire(referenceRobot(), ['pdh', 'ch00_pos'], ['kr1', 'pos']), ['pdh', 'ch00_neg'], ['kr1', 'neg'])
  p = addWire(addWire(p, ['pdh', 'ch00_pos'], ['kr1', 'neg'], false), ['pdh', 'ch00_neg'], ['kr1', 'pos'], false)
  const f = validate(p).filter(x => x.message.includes('kutup ters'))
  expect(f.map(x => x.severity)).toEqual(['error'])
  expect(f[0]!.nodeIds).toContain('kr1')
})
test('swapped main breaker studs give one finding without port ids', () => {
  let p = dropWire(dropWire(referenceRobot(), ['bat', 'pos'], ['brk', 'batt']), ['brk', 'aux'], ['pdh', 'main_pos'])
  p = addWire(addWire(p, ['bat', 'pos'], ['brk', 'aux'], false), ['brk', 'batt'], ['pdh', 'main_pos'], false)
  const f = validate(p)
  expect(f).toHaveLength(1)
  expect(f[0]!.message).toContain('ters')
  expect(f[0]!.message).not.toMatch(/\b(pos|batt|aux|main_pos)\b/)
})

test('an empty project gives no finding', () => { expect(validate(emptyProject())).toEqual([]) })
test('a robot without a roboRIO fails R701, without a radio fails R702', () => {
  expect(validate(removeNode(referenceRobot(), 'rio')).filter(x => x.rule === 'R701 (2026)' && x.severity === 'error')).toHaveLength(1)
  expect(validate(removeNode(referenceRobot(), 'radio')).map(x => [x.rule, x.severity])).toEqual([['R702 (2026)', 'error']])
})
test('a robot without a battery, main breaker or RSL still fails R601, R609 and R709', () => {
  expect(rules(removeNode(referenceRobot(), 'bat'))).toContain('R601 (2026)')
  expect(rules(removeNode(referenceRobot(), 'brk'))).toContain('R609 (2026)')
  expect(rules(removeNode(referenceRobot(), 'rsl'))).toContain('R709 (2026)')
})

test('a load on VRM pair 2 is fed and checked exactly like one on pair 1', () => {
  const base = swerveRobot()
  // the second wire on each VRM terminal moves to the twin terminal of pair 2
  const seen = new Set<string>()
  const move = (r: PortRef): PortRef => {
    if (r[0] !== 'vrm' || !/^out_.*_(pos|neg)$/.test(r[1])) return r
    return seen.has(r[1]) ? [r[0], `${r[1]}_2`] : (seen.add(r[1]), r)
  }
  const moved = { ...base, wires: base.wires.map(w => ({ ...w, from: move(w.from), to: move(w.to) })) }
  expect(moved.wires.some(w => w.from[1].endsWith('_2'))).toBe(true)
  expect(validate(moved)).toEqual(validate(base))
  // an overload shows on pair 2 as well: 2 A group limit is checked through the second pair
  expect(validate(setSlot(moved, 'pdh', 'ch09', undefined)).length).toBeGreaterThan(0)
})

test('a WAGO on a circuit with a breaker above its rating gets a warning', () => {
  const spliced = (device: string) => {
    let p = { ...referenceRobot(), nodes: [...referenceRobot().nodes, { id: 'wx', device, x: 40, y: 40, rotation: 0 }] }
    p = dropWire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
    p = addWire(p, ['pdh', 'ch00_pos'], ['wx', 'p1'], false)
    return addWire(p, ['wx', 'p2'], ['kr1', 'pos'], false)
  }
  const msgs = (device: string) => validate(spliced(device)).filter(f => f.message.includes('WAGO'))
  expect(msgs('wago').length).toBe(1) // 40 A breaker through a 32 A 221-413
  expect(msgs('wago_221_613').length).toBe(0) // 41 A part
})

test('a robot on a PDP 2.0 validates like one on a PDH', () => {
  const found = (pd: string) => validate(baseRobot(false, 'systemcore', pd)).map(f => `${f.severity} ${f.rule}`)
  expect(found('pdp2')).toEqual(found('pdh'))
  const step = buildGuide(baseRobot(false, 'systemcore', 'pdp2'), 'en').find(s => s.id === 'main')!
  expect(step.intro).toContain('PDP 2.0 +')
})
