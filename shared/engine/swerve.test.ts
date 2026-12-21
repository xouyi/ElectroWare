import { expect, test } from 'bun:test'
import { addWire, parseProject } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { buildBom } from '../bom'
import { dropWire, referenceRobot, setSlot, setWire, swerveRobot } from './fixtures'
import { buildNets } from './nets'
import { traceFeeds } from './power'
import { canRules } from './rules/can'
import { powerRules } from './rules/power'
import { validate } from './validate'

const run = (rules: typeof powerRules, p: Project) => {
  const nets = buildNets(p)
  return rules.flatMap(r => r({ project: p, nets, feeds: traceFeeds(p, nets) }))
}
const power = (p: Project) => run(powerRules, p)
const can = (p: Project) => run(canRules, p)
const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
  ({ id, device, x, y, rotation: 0, ...extra })
const withNodes = (p: Project, ...nodes: ProjectNode[]): Project => ({ ...p, nodes: [...p.nodes, ...nodes] })
const wire = (p: Project, a: PortRef, b: PortRef, paired = false) => addWire(p, a, b, paired)

test('the swerve example validates clean', () => { expect(validate(swerveRobot())).toEqual([]) })
test('the reference robot still validates clean', () => { expect(validate(referenceRobot())).toEqual([]) })

test('the swerve example has 8 Krakens with unique CAN ids, 4 CANcoders, a Pigeon, a VRM and an encoder', () => {
  const p = swerveRobot()
  const count = (d: string) => p.nodes.filter(n => n.device === d).length
  expect([count('kraken_x60'), count('cancoder'), count('pigeon2'), count('vrm'), count('through_bore_encoder')]).toEqual([8, 4, 1, 1, 1])
  const ids = p.nodes.filter(n => n.canId !== undefined).map(n => n.canId)
  expect(new Set(ids).size).toBe(ids.length)
  expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
})

test('the swerve VRM feeds real loads', () => {
  const p = swerveRobot()
  const vrm = p.nodes.find(n => n.device === 'vrm')!.id
  const fed = traceFeeds(p, buildNets(p)).filter(f => f.sourceNodeId === vrm).flatMap(f => f.loadNodeIds)
  expect(fed.length).toBeGreaterThan(0)
})

test('a third wire on a Kraken CAN H terminal is refused by addWire', () => {
  const p = swerveRobot()
  const kr = p.nodes.find(n => n.device === 'kraken_x60')!.id
  const krPorts = p.wires.filter(w => [w.from, w.to].some(r => r[0] === kr && r[1] === 'can_h'))
  expect(krPorts).toHaveLength(2)
  const q = withNodes(p, node('t9', 'can_terminator', 0, 0))
  expect(wire(q, ['t9', 'can_h'], [kr, 'can_h'])).toBe(q)
})

test('a WAGO end is never refused, the other end still is', () => {
  let p = withNodes(referenceRobot(), node('wx', 'wago', 0, 0), node('wy', 'wago', 4, 0))
  p = wire(p, ['wx', 'p1'], ['wy', 'p1'])
  p = wire(p, ['wx', 'p1'], ['wy', 'p2'])
  expect(p.wires.filter(w => w.from[0] === 'wx').length).toBe(2)
  expect(wire(p, ['rio', 'pos'], ['wx', 'p2'])).toBe(p)
})

test('an imported file over terminal capacity is accepted and reported', () => {
  const p = referenceRobot()
  const extra = { id: 'wx', from: ['rio', 'pos'] as PortRef, to: ['radio', 'pos'] as PortRef, awg: 18, color: 'red', waypoints: [] }
  const q = parseProject(JSON.parse(JSON.stringify({ ...p, wires: [...p.wires, extra] })))
  const f = validate(q).filter(x => x.message.includes('en fazla 1 kablo'))
  expect(f.length).toBeGreaterThan(0)
  expect(f[0]!.rule).toBe('iyi-uygulama')
  expect(f[0]!.wireIds).toContain('wx')
})

/** Reference robot plus an MPM on PDH ch02 (40A) and a Through Bore Encoder on its ch00 output. */
function mpmBench(fuse: number | null = 10): Project {
  let p = withNodes(referenceRobot(), node('mpm', 'mpm', 100, 0, fuse === null ? {} : { slots: { ch00: fuse } }), node('cc', 'cancoder', 110, 0))
  p = setSlot(p, 'pdh', 'ch02', 40)
  p = wire(p, ['pdh', 'ch02_pos'], ['mpm', 'pos'], true)
  p = wire(p, ['mpm', 'ch00_pos'], ['cc', 'pos'], true)
  return p
}

test('a load fed from an MPM output gets no power finding', () => { expect(power(mpmBench())).toEqual([]) })

test('a load on an empty MPM slot is an error', () => {
  const f = power(mpmBench(null))
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('error')
  expect(f[0]!.nodeIds).toEqual(['mpm', 'cc'])
})

test('a load on an MPM that is not fed from the PD fails R610', () => {
  const p = dropWire(dropWire(mpmBench(), ['pdh', 'ch02_pos'], ['mpm', 'pos']), ['pdh', 'ch02_neg'], ['mpm', 'neg'])
  const f = power(p)
  expect(f.some(x => x.rule === 'R610' && x.nodeIds.includes('cc'))).toBe(true)
  expect(f.some(x => x.rule === 'R610' && x.nodeIds.includes('mpm'))).toBe(true)
})

test('an MPM fuse above 15A is an error', () => {
  expect(power(mpmBench(20)).some(x => x.severity === 'error' && x.nodeIds.includes('mpm'))).toBe(true)
})

test('a motor controller on an MPM output fails R621', () => {
  let p = setSlot(mpmBench(), 'pdh', 'ch01', undefined)
  p = dropWire(dropWire(p, ['pdh', 'ch01_pos'], ['sm1', 'pos']), ['pdh', 'ch01_neg'], ['sm1', 'neg'])
  p = { ...p, nodes: p.nodes.map(n => (n.id === 'mpm' ? { ...n, slots: { ch00: 10, ch01: 15 } } : n)) }
  p = wire(p, ['mpm', 'ch01_pos'], ['sm1', 'pos'], true)
  expect(power(p).map(x => x.rule)).toEqual(['R621'])
})

test('VRM on a 30A breaker fails R621; 20A is fine', () => {
  const p = swerveRobot()
  const vrm = p.nodes.find(n => n.device === 'vrm')!.id
  const f = traceFeeds(p, buildNets(p)).find(x => x.loadNodeIds.includes(vrm))!
  expect(validate(setSlot(p, f.sourceNodeId, f.slot.id, 30)).map(x => x.rule)).toContain('R621')
})

test('a 24 AWG wire on a VRM 2A output fails R622 (22 AWG minimum)', () => {
  const p = swerveRobot()
  const w = p.wires.find(x => x.from[1] === 'out_12v_2a_pos' || x.to[1] === 'out_12v_2a_pos')!
  expect(validate(setWire(p, w.from, w.to, { awg: 24 })).map(x => x.rule)).toEqual(['R622'])
})

test('an encoder wired to a roboRIO DIO port gets no finding; one without a signal wire is a warning only', () => {
  const p = swerveRobot()
  const enc = p.nodes.find(n => n.device === 'through_bore_encoder')!.id
  const bare = { ...p, wires: p.wires.filter(w => w.from[0] !== enc && w.to[0] !== enc) }
  const f = validate(bare)
  expect(f).toHaveLength(1)
  expect(f[0]).toMatchObject({ severity: 'warning', rule: 'iyi-uygulama', nodeIds: [enc] })
})

/** Reference robot with a CANivore on the roboRIO USB port and two Pigeons on its own bus. */
function canivoreBench(): Project {
  let p = withNodes(referenceRobot(),
    node('cv', 'canivore', 100, 0, { termination: true }),
    node('pa', 'pigeon2', 110, 0, { canId: 1 }), node('pb', 'pigeon2', 120, 0, { canId: 2 }),
    node('tz', 'can_terminator', 130, 0))
  p = wire(p, ['rio', 'usb'], ['cv', 'usb'])
  for (const s of ['h', 'l']) {
    p = wire(p, ['cv', `can_${s}`], ['pa', `can_${s}_1`])
    p = wire(p, ['pa', `can_${s}_2`], ['pb', `can_${s}_1`])
    p = wire(p, ['pb', `can_${s}_2`], ['tz', `can_${s}`])
  }
  return p
}

test('a CANivore bus wired and terminated at both ends gives no CAN finding', () => { expect(can(canivoreBench())).toEqual([]) })

test('a CANivore bus with one terminator is an error that leaves the roboRIO bus alone', () => {
  const p = canivoreBench()
  const f = can({ ...p, nodes: p.nodes.map(n => (n.id === 'cv' ? { ...n, termination: false } : n)) })
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('error')
  expect(f[0]!.nodeIds).toEqual(['tz'])
})

test('a CANivore off the roboRIO USB port is the one R717 error; its devices are not also reported missing', () => {
  const f = can(dropWire(canivoreBench(), ['rio', 'usb'], ['cv', 'usb']))
  expect(f.map(x => [x.rule, x.nodeIds])).toEqual([['R717', ['cv']]])
})

test('the same CAN id on two buses is not a warning; on one bus it is', () => {
  const p = canivoreBench()
  // The reference roboRIO bus has no Pigeon, so move pa's id onto a second roboRIO-bus Pigeon.
  let q = withNodes(p, node('pc', 'pigeon2', 140, 0, { canId: 1 }))
  q = dropWire(dropWire(q, ['sm1', 'can_h_2'], ['pdh', 'can_h_1']), ['sm1', 'can_l_2'], ['pdh', 'can_l_1'])
  for (const s of ['h', 'l']) {
    q = wire(q, ['sm1', `can_${s}_2`], ['pc', `can_${s}_1`])
    q = wire(q, ['pc', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  expect(can(q)).toEqual([])
  const r = { ...q, nodes: q.nodes.map(n => (n.id === 'pb' ? { ...n, canId: 1 } : n)) }
  const w = can(r).filter(x => x.severity === 'warning')
  expect(w).toHaveLength(1)
  expect(w[0]!.nodeIds.sort()).toEqual(['pa', 'pb'])
})

test('the print sheet lists PD channels only', () => {
  const b = buildBom(swerveRobot())
  expect(b.channels.every(c => /^ch\d\d$/.test(c.channel))).toBe(true)
  expect(b.channels.length).toBe(12)
})

/** A CANivore bus only: the roboRIO's own CAN ports are bare. */
const canivoreOnly = (): Project => {
  const p = canivoreBench()
  return { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => ['rio', 'wh', 'wl', 'kr1', 'sm1', 'pdh'].includes(r[0]) && /^(can_|p\d)/.test(r[1]))) }
}

test('a roboRIO with bare CAN ports gets no finding from a CANivore bus', () => {
  const p = canivoreOnly()
  expect(can(p).some(x => x.nodeIds.includes('rio'))).toBe(false)
})

test('a CANivore with CAN wires but no USB lead is an error, and its bus is still checked', () => {
  const p = dropWire(canivoreOnly(), ['rio', 'usb'], ['cv', 'usb'])
  const f = can(p)
  expect(f.some(x => x.severity === 'error' && x.rule === 'R717' && x.nodeIds.includes('cv'))).toBe(true)
  const cut = can({ ...p, nodes: p.nodes.map(n => (n.id === 'cv' ? { ...n, termination: false } : n)) })
  expect(cut.some(x => x.message.includes('sonlandırma') && x.nodeIds.includes('tz'))).toBe(true)
})

test('a USB-less CANivore with no V+ wire is not powered', () => {
  const p = dropWire(canivoreBench(), ['rio', 'usb'], ['cv', 'usb'])
  expect(power(p).some(x => x.nodeIds.includes('cv'))).toBe(true)
  expect(power(canivoreBench()).some(x => x.nodeIds.includes('cv'))).toBe(false)
})

test('a CANivore USB lead on a roboRIO DIO pin does not make a bus root', () => {
  const p = wire(dropWire(canivoreOnly(), ['rio', 'usb'], ['cv', 'usb']), ['rio', 'dio0'], ['cv', 'usb'])
  expect(can(p).some(x => x.rule === 'R717' && x.nodeIds.includes('cv'))).toBe(true)
})

test('the swerve chain with both roboRIO CAN leads removed reports every device off the chain', () => {
  const p = swerveRobot()
  const q = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => r[0] === 'rio' && /^can_/.test(r[1]))) }
  const off = validate(q).filter(x => x.severity === 'error' && x.message.includes('CAN zincirine bağlı değil'))
  expect(off.length).toBe(13) // 8 Krakens, 4 CANcoders and the Pigeon; the PDH is a warning
})

test('an encoder supply on a 12V PDH channel is an error; on a VRM 5V output it is fine', () => {
  const p = setSlot(swerveRobot(), 'pdh', 'ch02', 40)
  const f = validate(wire(p, ['pdh', 'ch02_pos'], ['enc', 'pos'], true))
  expect(f.some(x => x.severity === 'error' && x.rule === 'iyi-uygulama' && x.nodeIds.includes('enc') && x.message.includes('5V'))).toBe(true)
  expect(validate(wire(swerveRobot(), ['vrm', 'out_5v_2a_pos'], ['enc', 'pos'], true))).toEqual([])
  // +V on the 5V output's negative terminal: wrong polarity.
  expect(validate(wire(swerveRobot(), ['vrm', 'out_5v_2a_neg'], ['enc', 'pos'])).some(x => x.severity === 'error' && x.nodeIds.includes('enc'))).toBe(true)
})

test('a VRM fed from an MPM: its loads are told the VRM must be fed straight from the PD', () => {
  let p = withNodes(mpmBench(), node('vrm', 'vrm', 130, 0), node('cc2', 'cancoder', 140, 0))
  p = { ...p, nodes: p.nodes.map(n => (n.id === 'mpm' ? { ...n, slots: { ch00: 10, ch01: 10 } } : n)) }
  p = wire(wire(p, ['mpm', 'ch01_pos'], ['vrm', 'pos'], true), ['vrm', 'out_12v_2a_pos'], ['cc2', 'pos'], true)
  const f = power(p).find(x => x.nodeIds.includes('cc2'))!
  expect(f.rule).toBe('R610')
  expect(f.message).toContain('doğrudan PD')
})

test('MPM fuses summing above its 40A total are a warning; 40A is fine', () => {
  const fuses = (s: Record<string, number>) => ({ ...mpmBench(), nodes: mpmBench().nodes.map(n => (n.id === 'mpm' ? { ...n, slots: s } : n)) })
  expect(power(fuses({ ch00: 15, ch01: 15, ch02: 10 }))).toEqual([])
  const f = power(fuses({ ch00: 15, ch01: 15, ch02: 15 }))
  expect(f.map(x => [x.severity, x.rule, x.nodeIds[0]])).toEqual([['warning', 'iyi-uygulama', 'mpm']])
  expect(f[0]!.message).toContain('45A')
})

test('a 12V device on a VRM 5V output is a voltage error; an encoder on 12V says it takes 3.3-5V', () => {
  let p = dropWire(dropWire(swerveRobot(), ['vrm', 'out_12v_2a_pos'], ['fl_cc', 'pos']), ['vrm', 'out_12v_2a_neg'], ['fl_cc', 'neg'])
  p = wire(p, ['vrm', 'out_5v_2a_pos'], ['fl_cc', 'pos'], true)
  const f = validate(p)
  expect(f.map(x => [x.severity, x.rule, x.nodeIds[0]])).toEqual([['error', 'iyi-uygulama', 'fl_cc']])
  expect(f[0]!.message).toContain('5V')
  const e = validate(wire(setSlot(swerveRobot(), 'pdh', 'ch02', 10), ['pdh', 'ch02_pos'], ['enc', 'pos'], true))
  expect(e.map(x => [x.severity, x.rule, x.nodeIds[0]])).toEqual([['error', 'iyi-uygulama', 'enc']])
  expect(e[0]!.message).toContain('12V')
})
