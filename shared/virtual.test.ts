import { describe, expect, test } from 'bun:test'
import { bomCsv, wireTotals } from './bom'
import { virtualRobot } from './engine/guideSchematics'
import { validate } from './engine/validate'
import { addWire, emptyProject, nodesInZone, parseProject } from './project'
import type { PortRef, Project } from './project'
import { routeAll } from './routeAll'
import { decodeShare, encodeShare } from './share'
import { dropStaleCorners, layoutTags, outgoingWires, setVirtual, tagText, virtualizeNew, chipSummaries } from './virtual'
import type { TagEnd } from './virtual'

const project = (...wires: [PortRef, PortRef][]): Project => ({
  ...emptyProject('en'),
  nodes: [
    { id: 'pdh', device: 'pdh', x: 0, y: 0, rotation: 0 },
    { id: 'a', device: 'spark_max', x: 40, y: 0, rotation: 0, label: 'Intake' },
    { id: 'b', device: 'spark_max', x: 40, y: 20, rotation: 0 },
  ],
  wires: wires.map(([from, to], i) => ({ id: `w${i + 1}`, from, to, waypoints: [], awg: 12, color: 'red' })),
})
const base = () => project([['pdh', 'ch03_pos'], ['a', 'pos']], [['a', 'can_h_2'], ['b', 'can_h_1']])
const stored = (p: unknown) => parseProject(JSON.parse(JSON.stringify(p)))

describe('the virtual flag', () => {
  test('survives save, load and a share link', async () => {
    const p = setVirtual(base(), ['w1'], true)
    expect(stored(p).wires.map(w => w.virtual)).toEqual([true, undefined])
    expect((await decodeShare(await encodeShare(p))).wires[0]!.virtual).toBe(true)
  })
  test('anything but a boolean is dropped', () => {
    const p = base()
    for (const virtual of ['yes', 1, null, {}]) {
      const q = stored({ ...p, wires: [{ ...p.wires[0], virtual }] })
      expect('virtual' in q.wires[0]!).toBe(false)
    }
  })
})

describe('setVirtual', () => {
  test('toggles only the given wires, keeps corners, and gives back the old wire shape', () => {
    const p = base()
    p.wires[0]!.waypoints = [[20, 3]]
    const v = setVirtual(p, ['w1'], true)
    expect(v.wires[0]).toEqual({ ...p.wires[0]!, virtual: true })
    expect(v.wires[1]).toBe(p.wires[1]!)
    expect(setVirtual(v, ['w1'], false).wires).toEqual(p.wires)
  })
  test('the same project when nothing changes (no undo step)', () => {
    const p = base()
    expect(setVirtual(p, ['w1'], false)).toBe(p)
    expect(setVirtual(p, ['nope'], true)).toBe(p)
  })
  test('outgoing wires have exactly one end inside', () => {
    const p = base()
    expect(outgoingWires(p, ['a']).map(w => w.id)).toEqual(['w1', 'w2'])
    expect(outgoingWires(p, ['a', 'b']).map(w => w.id)).toEqual(['w1'])
    expect(outgoingWires(p, ['pdh', 'a', 'b'])).toEqual([])
  })
})

describe('corners of a virtual wire when parts move', () => {
  const virtual = () => {
    const p = setVirtual(base(), ['w1'], true)
    return { ...p, wires: p.wires.map(w => (w.id === 'w1' ? { ...w, waypoints: [[20, 3]] as [number, number][] } : w)) }
  }
  const moved = (p: Project, ids: string[]) => ({ ...p, nodes: p.nodes.map(n => (ids.includes(n.id) ? { ...n, x: n.x + 2 } : n)) })
  test('kept when the ends stay', () => {
    const p = virtual()
    expect(dropStaleCorners(p, moved(p, ['b']))).toEqual(moved(p, ['b']))
  })
  test('dropped when an end moved', () => {
    const p = virtual()
    expect(dropStaleCorners(p, moved(p, ['a'])).wires[0]!.waypoints).toEqual([])
  })
  test('kept when both ends moved alike and the corners travelled with them', () => {
    const p = virtual()
    const q = moved(p, ['a', 'pdh'])
    q.wires = q.wires.map(w => (w.id === 'w1' ? { ...w, waypoints: [[22, 3]] } : w))
    expect(dropStaleCorners(p, q)).toBe(q)
  })
})

describe('what else treats virtual wires differently', () => {
  test('the router lays out no virtual wire', () => {
    expect([...routeAll(setVirtual(base(), ['w1'], true)).keys()]).toEqual(['w2'])
  })
  test('parts list length is the right-angle distance between the pins plus the allowance, whatever was routed', () => {
    const p = base()
    const plain = wireTotals(p, new Map()).totalMm
    const long = new Map([['w1', [{ x: 0, y: 0 }, { x: 10000, y: 0 }]]])
    expect(wireTotals(setVirtual(p, ['w1'], true), long).totalMm).toBe(plain)
    expect(bomCsv(setVirtual(p, ['w1'], true), long, 'metric')).toBe(bomCsv(p, new Map(), 'metric'))
  })
})

describe('tags', () => {
  test('name the other end, a PD channel by its number', () => {
    const p = base()
    expect(tagText(p, ['pdh', 'ch03_pos'])).toBe('→ PDH CH3 +')
    expect(tagText(p, ['pdh', 'ch03_neg'])).toBe('→ PDH CH3 −')
    expect(tagText(p, ['a', 'pos'])).toBe('→ Intake V+')
    expect(tagText(p, ['b', 'can_h_1'])).toBe('→ SPARK MAX 1 CANH')
  })
  const box = { x: 0, y: 0, w: 100, h: 100 }
  const end = (key: string, x: number, y: number, dx: number, dy: number): TagEnd => ({ key, node: 'n', pin: { x, y }, dir: { x: dx, y: dy }, box, length: 60 })
  test('leave the body by 1.5 cells and do not overlap on close pins', () => {
    const t = layoutTags([end('p', 90, 40, 1, 0), end('q', 90, 46, 1, 0), end('r', 60, 46, 1, 0), end('s', 40, 5, 0, -1), end('u', 44, 5, 0, -1)])
    expect(t.get('p')!.rect.x).toBe(124)
    const rects = [...t.values()].map(x => x.rect)
    for (const [i, a] of rects.entries()) {
      for (const b of rects.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
    }
    // A vertical stub carries its text upright, above the body.
    expect(t.get('s')!.rect).toMatchObject({ y: -84, h: 60 })
  })
  test('tags of two facing parts do not cover each other', () => {
    const facing: TagEnd = { key: 'f', node: 'm', pin: { x: 200, y: 40 }, dir: { x: -1, y: 0 }, box: { x: 190, y: 0, w: 100, h: 100 }, length: 60 }
    const t = layoutTags([end('p', 90, 40, 1, 0), facing])
    expect(Math.abs(t.get('p')!.rect.y - t.get('f')!.rect.y)).toBeGreaterThanOrEqual(13)
  })
  test('a lone tag sits level with its pin', () => {
    const r = layoutTags([end('p', 90, 40, 1, 0)]).get('p')!.rect
    expect(r.y + r.h / 2).toBe(40)
  })
})

test.each(['tr', 'en'] as const)('the virtual-wire example passes every rule in %s; what leaves a zone is virtual, the rest is not', (lang) => {
  const p = virtualRobot(lang)
  expect(validate(p, lang)).toEqual([])
  expect(p.zones!.length).toBe(3)
  const leaving = new Set(p.zones!.flatMap(z => outgoingWires(p, nodesInZone(p, z.id)).map(w => w.id)))
  expect(new Set(p.wires.filter(w => w.virtual).map(w => w.id))).toEqual(leaving)
  expect(p.zones!.map(z => nodesInZone(p, z.id).length)).toEqual([12, 2, 2])
})

describe('virtualizeNew', () => {
  test('marks what was just drawn, both wires of a pair, and nothing else', () => {
    const p = project([['a', 'can_h_2'], ['b', 'can_h_1']])
    const q = virtualizeNew(p, addWire(p, ['pdh', 'ch03_pos'], ['a', 'pos'], true))
    expect(q.wires.map(w => !!w.virtual)).toEqual([false, true, true])
    expect(virtualizeNew(p, p)).toBe(p)
  })
})

describe('chipSummaries', () => {
  test('names the far parts, counts when the names do not fit, ignores normal wires', () => {
    const p = setVirtual(base(), ['w1'], true)
    expect(chipSummaries(p, 'en')).toEqual([{ node: 'pdh', text: '→ Intake', wires: ['w1'] }, { node: 'a', text: '→ PDH', wires: ['w1'] }])
    p.nodes[2]!.label = 'Back right drive motor'
    const both = setVirtual(p, ['w2'], true)
    expect(chipSummaries(both, 'en').find(c => c.node === 'a')!.text).toBe('→ 2 wires')
    expect(chipSummaries(both, 'en').find(c => c.node === 'b')!.text).toBe('→ Intake')
    expect(chipSummaries(base(), 'en')).toEqual([])
  })
})
