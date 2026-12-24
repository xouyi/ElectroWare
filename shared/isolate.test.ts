import { describe, expect, test } from 'bun:test'
import { followParts, isolated } from './isolate'
import { emptyProject } from './project'
import type { PortRef, Project } from './project'

const project = (parts: Record<string, string>, ...wires: [PortRef, PortRef][]): Project => ({
  ...emptyProject('en'),
  nodes: Object.entries(parts).map(([id, device]) => ({ id, device, x: 0, y: 0, rotation: 0 })),
  wires: wires.map(([from, to], i) => ({ id: `w${i + 1}`, from, to, waypoints: [], awg: 22, color: 'white' })),
})
const p = project({ pdh: 'pdh', w: 'wago', a: 'spark_max', b: 'spark_max', m: 'neo' },
  [['pdh', 'ch00_pos'], ['w', 'p1']], [['w', 'p2'], ['a', 'pos']], [['a', 'a'], ['m', 'a']], [['b', 'can_h_1'], ['pdh', 'can_h_1']])
const of = (ids: string[]) => { const c = isolated(p, ids); return { nodes: [...c.nodes].sort(), wires: [...c.wires].sort() } }

describe('the isolated view', () => {
  test('a part, its wires and the parts at their other ends, on through splices', () => {
    expect(of(['a'])).toEqual({ nodes: ['a', 'm', 'pdh', 'w'], wires: ['w1', 'w2', 'w3'] })
  })
  test('several parts add up', () => {
    expect(of(['m', 'b'])).toEqual({ nodes: ['a', 'b', 'm', 'pdh'], wires: ['w3', 'w4'] })
  })
  test('a part without wires is shown alone', () => {
    expect(isolated(project({ a: 'spark_max', b: 'spark_max' }), ['a'])).toEqual({ nodes: new Set(['a']), wires: new Set(), zones: new Set(), notes: new Set() })
  })
})

describe('zones and notes while isolated', () => {
  test('the zone holding an isolated part and its notes stay bright, the others do not', () => {
    const z = { ...project({ a: 'spark_max', b: 'spark_max' }),
      zones: [{ id: 'z1', name: 'A', x: -2, y: -2, w: 20, h: 12 }, { id: 'z2', name: 'B', x: 40, y: 40, w: 20, h: 12 }],
      notes: [{ id: 'n1', text: 'in', x: 1, y: 1, w: 4, h: 3 }, { id: 'n2', text: 'out', x: 42, y: 42, w: 4, h: 3 }] }
    z.nodes[1]!.x = 100
    const c = isolated(z, ['a'])
    expect([...c.zones]).toEqual(['z1'])
    expect([...c.notes]).toEqual(['n1'])
  })
})

describe('the isolated set after an edit', () => {
  const before = project({ a: 'spark_max', b: 'spark_max' }).nodes
  const set = new Set(['a'])
  test('a new part joins, a new splice connector does not', () => {
    const after = [...before, ...project({ c: 'neo', w: 'wago' }).nodes]
    expect(followParts(set, before, after)).toEqual(new Set(['a', 'c']))
  })
  test('nothing left (deleted, or another project): the view ends', () => {
    expect(followParts(set, before, before.slice(1))).toBeUndefined()
    expect(followParts(set, before, project({ x: 'neo' }).nodes)).toBeUndefined()
  })
})
