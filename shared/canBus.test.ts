import { expect, test } from 'bun:test'
import { canBuses } from './canBus'
import { competitionRobot, mechanismRobot } from './engine/guideSchematics'
import { emptyProject } from './project'

test('competition robot: one chain, in wiring order, terminated at both ends', () => {
  const { buses, off, problems } = canBuses(competitionRobot('en'), 'en')
  expect(buses.map(b => b.chain.map(x => x.id))).toEqual([['sc', 'pg', 'lf', 'lb', 'rb', 'rf', 'candle', 'sh_top', 'sh_bot', 'range', 'fxs', 'in_sm', 'pdh']])
  expect(buses[0]!.chain.filter(x => x.terminated).map(x => x.id)).toEqual(['sc', 'pdh'])
  expect(buses[0]!.chain.some(x => x.open || x.branches.length)).toBe(false)
  expect([off, problems]).toEqual([[], []])
})

test('a CANivore gets its own strip and shares no device; ID and wiring faults show', () => {
  const p = mechanismRobot('en')
  const view = canBuses(p, 'en')
  expect(view.buses.map(b => b.chain.map(x => x.id))).toEqual([['rio', 'flex', 'pdh'], ['civ', 'x44', 'term']])
  delete p.nodes.find(n => n.id === 'flex')!.canId
  p.nodes.find(n => n.id === 'pdh')!.termination = false
  const broken = canBuses(p, 'en')
  expect(broken.buses[0]!.chain.find(x => x.id === 'flex')!.missingId).toBe(true)
  expect(broken.buses[0]!.chain.at(-1)!.open).toBe(true)
  expect(broken.problems).toHaveLength(1)
  // Pulling the SPARK Flex off the chain leaves it and the PDH behind it on no bus.
  p.wires = p.wires.filter(w => !(w.from[0] === 'rio' && w.to[0] === 'flex'))
  expect(canBuses(p, 'en').off.map(o => o.id).sort()).toEqual(['flex', 'pdh'])
})

test('parts hanging off a splice: one carries the trunk on, the other is a branch of the device before it', () => {
  const p = emptyProject('en')
  for (const [id, device] of [['rio', 'systemcore'], ['jh', 'wago'], ['jl', 'wago'], ['a', 'spark_max'], ['b', 'spark_max'], ['c', 'spark_max']] as const) p.nodes.push({ id, device, x: 0, y: 0, rotation: 0 })
  const wire = (from: [string, string], to: [string, string]) => p.wires.push({ id: `${from}${to}`, from, to, awg: 22, color: 'yellow', waypoints: [] })
  for (const [s, j] of [['h', 'jh'], ['l', 'jl']] as const) {
    wire(['rio', `can_${s}_s0`], ['a', `can_${s}_1`])
    wire(['a', `can_${s}_2`], [j, 'p1'])
    wire([j, 'p2'], ['b', `can_${s}_1`])
    wire([j, 'p3'], ['c', `can_${s}_1`])
  }
  const chain = canBuses(p, 'en').buses[0]!.chain
  expect(chain.map(x => x.id)).toEqual(['rio', 'a', 'b'])
  expect(chain[1]!.branches.map(x => x.map(y => y.id))).toEqual([['c']])
  expect(canBuses(emptyProject('en'))).toEqual({ buses: [], off: [], problems: [] })
})
