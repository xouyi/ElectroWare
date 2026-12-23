import { describe, expect, test } from 'bun:test'
import { connected } from './connected'
import { emptyProject } from './project'
import type { PortRef, Project } from './project'

const project = (parts: Record<string, string>, ...wires: [PortRef, PortRef][]): Project => ({
  ...emptyProject('en'),
  nodes: Object.entries(parts).map(([id, device]) => ({ id, device, x: 0, y: 0, rotation: 0 })),
  wires: wires.map(([from, to], i) => ({ id: `w${i + 1}`, from, to, waypoints: [], awg: 22, color: 'white' })),
})
const of = (p: Project, id: string) => {
  const c = connected(p, id)
  return { nodes: [...c.nodes].sort(), wires: [...c.wires].sort() }
}

describe('what a part is wired to', () => {
  test('a direct wire', () => {
    const p = project({ pdh: 'pdh', sm: 'spark_max' }, [['pdh', 'ch00_pos'], ['sm', 'pos']])
    expect(of(p, 'sm')).toEqual({ nodes: ['pdh'], wires: ['w1'] })
  })
  test('through a WAGO: the connector, its wires and the parts beyond it', () => {
    const p = project({ pdh: 'pdh', w: 'wago', a: 'spark_max', b: 'spark_max' },
      [['pdh', 'ch00_pos'], ['w', 'p1']], [['w', 'p2'], ['a', 'pos']], [['w', 'p3'], ['b', 'pos']])
    expect(of(p, 'a')).toEqual({ nodes: ['b', 'pdh', 'w'], wires: ['w1', 'w2', 'w3'] })
    expect(of(p, 'w')).toEqual({ nodes: ['a', 'b', 'pdh'], wires: ['w1', 'w2', 'w3'] })
  })
  test('through two chained WAGOs', () => {
    const p = project({ pdh: 'pdh', u: 'wago', v: 'wago', a: 'spark_max' },
      [['pdh', 'ch00_pos'], ['u', 'p1']], [['u', 'p2'], ['v', 'p1']], [['v', 'p2'], ['a', 'pos']])
    expect(of(p, 'pdh')).toEqual({ nodes: ['a', 'u', 'v'], wires: ['w1', 'w2', 'w3'] })
  })
  test('a part with no wires', () => {
    expect(of(project({ a: 'spark_max' }), 'a')).toEqual({ nodes: [], wires: [] })
  })
  test('a CAN daisy chain shows the neighbours, not the whole bus', () => {
    const p = project({ a: 'spark_max', b: 'spark_max', c: 'spark_max', d: 'spark_max' },
      [['a', 'can_h_2'], ['b', 'can_h_1']], [['b', 'can_h_2'], ['c', 'can_h_1']], [['c', 'can_h_2'], ['d', 'can_h_1']])
    expect(of(p, 'b')).toEqual({ nodes: ['a', 'c'], wires: ['w1', 'w2'] })
  })
})
