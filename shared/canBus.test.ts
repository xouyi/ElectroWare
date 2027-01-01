import { expect, test } from 'bun:test'
import { BUS_COLORS, busColors, canBuses, paintBuses, recolorBus } from './canBus'
import { competitionRobot, mechanismRobot, multiBusRobot } from './engine/guideSchematics'
import { emptyProject, parseProject } from './project'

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

test('each bus has its own CAN H colour: automatic by Systemcore port, then per CANivore, until one is picked', () => {
  const p = emptyProject('en')
  for (const [id, device] of [['sc', 'systemcore'], ['a', 'spark_max'], ['b', 'spark_max'], ['c', 'spark_max']] as const) p.nodes.push({ id, device, x: 0, y: 0, rotation: 0 })
  const wire = (id: string, from: [string, string], to: [string, string]) => p.wires.push({ id, from, to, awg: 22, color: id[0] === 'l' ? 'green' : 'yellow', waypoints: [] })
  wire('h0', ['sc', 'can_h_s0'], ['a', 'can_h_1'])
  wire('l0', ['sc', 'can_l_s0'], ['a', 'can_l_1'])
  wire('h2', ['sc', 'can_h_s2'], ['b', 'can_h_1'])
  wire('l2', ['sc', 'can_l_s2'], ['b', 'can_l_1'])
  // A chain that reaches no controller port yet is on no bus: it keeps its own colour.
  wire('x', ['c', 'can_h_1'], ['c', 'can_h_2'])
  const colors = (q: typeof p) => Object.fromEntries(q.wires.map(w => [w.id, w.color]))
  expect(busColors(p).map(b => [b.h, b.color, b.wireIds])).toEqual([['can_h_s0', 'yellow', ['h0']], ['can_h_s2', 'pink', ['h2']]])
  const painted = paintBuses(p)
  expect(colors(painted)).toEqual({ h0: 'yellow', l0: 'green', h2: 'pink', l2: 'green', x: 'yellow' })
  expect(paintBuses(painted)).toBe(painted)
  // Picking a colour on a CAN H wire recolours its bus and is kept in the file; other wires are not a bus's colour.
  const grey = recolorBus(painted, 'h2', 'grey')!
  expect([grey.nodes[0]!.canColors, colors(grey).h2, colors(grey).h0]).toEqual([{ can_h_s2: 'grey' }, 'grey', 'yellow'])
  expect(busColors(parseProject(structuredClone(grey))).map(b => b.color)).toEqual(['yellow', 'grey'])
  expect(canBuses(grey, 'en').buses.map(b => b.color)).toEqual(['yellow', 'grey'])
  expect([recolorBus(painted, 'l2', 'pink'), recolorBus(painted, 'x', 'pink')]).toEqual([undefined, undefined])
  for (const bad of [{ can_h_s2: 'teal' }, { can_l_s2: 'pink' }, { nope: 'pink' }, 'pink']) {
    expect(() => parseProject({ ...p, nodes: [{ ...p.nodes[0], canColors: bad }, ...p.nodes.slice(1)] })).toThrow()
  }
  expect(busColors(mechanismRobot('en')).map(b => [b.root, b.color])).toEqual([['rio', 'yellow'], ['civ', 'brown']])
  // The five-bus example: S0-S4 in order, yellow first.
  expect(busColors(multiBusRobot('en')).map(b => b.color)).toEqual(BUS_COLORS.slice(0, 5))
})
