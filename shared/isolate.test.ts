import { describe, expect, test } from 'bun:test'
import { isolated } from './isolate'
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
    expect(isolated(project({ a: 'spark_max', b: 'spark_max' }), ['a'])).toEqual({ nodes: new Set(['a']), wires: new Set() })
  })
})
