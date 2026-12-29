// Test support, used by the per-device tests only: the smallest legal robot with one catalog device wired into it, and the
// drawn route of a wire. A new device file is picked up here without writing anything.
import { catalog } from './index'
import type { DeviceDef, PortDef } from './types'
import { suggestFuses } from '../engine/fuses'
import { addWire, emptyProject, partnerPort, portPosition } from '../project'
import type { PortRef, Project, ProjectNode, Wire } from '../project'
import { portDir, route } from '../route'
import type { Pt } from '../route'

const CELL = 16
/** The device under test always has this node id, so it can be searched for in generated text. */
export const DUT = 'zzdut'

const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
  ({ id, device, x, y, rotation: 0, ...extra })

/** Adds a wire and fails loudly when the project refuses it. */
function wire(p: Project, a: PortRef, b: PortRef, paired = false): Project {
  const next = addWire(p, a, b, paired)
  if (next === p) throw new Error(`wire refused: ${a.join('.')} -> ${b.join('.')}`)
  return next
}

/** Systemcore -> a WAGO per CAN line -> `end`, with the single CAN pair of `id` on the WAGOs' third port. */
function spliced(p: Project, id: string, end: string): Project {
  p = { ...p, nodes: [...p.nodes, node('wh', 'wago', 70, 60), node('wl', 'wago', 76, 60)] }
  const endPort = p.nodes.find(n => n.id === end)!.device === 'can_terminator' ? '' : '_1'
  for (const [s, w] of [['h', 'wh'], ['l', 'wl']] as const) {
    p = wire(p, ['rio', `can_${s}_s0`], [w, 'p1'])
    p = wire(p, [w, 'p2'], [end, `can_${s}${endPort}`])
    p = wire(p, [w, 'p3'], [id, `can_${s}`])
  }
  return p
}

/** Battery, breaker, PD (a PDH unless `pd` says otherwise), controller, radio and RSL, with CAN from the controller to the terminated PDH. Validates clean. */
export function baseRobot(skipCan = false, controller = 'systemcore', pd = 'pdh', radio = 'radio'): Project {
  // A PD with two CAN pairs ends the chain itself; one with a single pair (Thrifty PowerHub) is spliced in.
  const pdCan = catalog[pd]!.ports.some(x => x.id === 'can_h_1')
  const pdSplice = !pdCan && catalog[pd]!.ports.some(x => x.id === 'can_h')
  let p: Project = {
    ...emptyProject(),
    name: 'Deneme robotu',
    nodes: [
      node('bat', 'battery', 0, 60), node('brk', 'main_breaker', 30, 58),
      node('pdh', pd, 50, 20, { ...(pdCan ? { termination: true } : {}), ...(pdCan || pdSplice ? { canId: 1 } : {}), slots: { ch20: 10, ch21: 10 } }),
      node('rio', controller, 10, 0), node('radio', radio, 10, 24), node('rsl', 'rsl', 30, 26),
    ],
  }
  p = wire(p, ['bat', 'pos'], ['brk', 'batt'])
  p = wire(p, ['brk', 'aux'], ['pdh', 'main_pos'])
  p = wire(p, ['bat', 'neg'], ['pdh', 'main_neg'])
  p = wire(p, ['pdh', 'ch20_pos'], ['rio', 'pos'], true)
  p = wire(p, ['pdh', 'ch21_pos'], ['radio', 'pos'], true)
  p = wire(p, ['rio', 'ethernet'], ['radio', 'rio'])
  p = wire(p, ['rio', 'rsl_s'], ['rsl', 'lb'])
  p = wire(p, ['rio', 'rsl_gnd'], ['rsl', 'n'])
  p = wire(p, ['rsl', 'la'], ['rsl', 'lb'])
  if (!skipCan && pdCan) for (const s of ['h', 'l']) p = wire(p, ['rio', catalog[controller]!.ports.find(x => x.kind === `can_${s}`)!.id], ['pdh', `can_${s}_1`])
  if (!skipCan && pdSplice) {
    p = { ...p, nodes: [...p.nodes, node('term', 'can_terminator', 90, 40)] }
    p = spliced(p, 'pdh', 'term')
  }
  return p
}

const portsOf = (d: DeviceDef, kind: PortDef['kind']) => d.ports.filter(x => x.kind === kind)
/** The supply input of a device: a positive terminal that has a negative partner and is not an output of the device. */
const powerInput = (d: DeviceDef) => portsOf(d, 'power_pos').find(x => partnerPort(d, x.id) && !d.slots?.some(s => s.group === x.group))

/** Which parts of the base robot already are this device. */
const IN_BASE: Record<string, string> = { battery: 'bat', main_breaker: 'brk', pdh: 'pdh', systemcore: 'rio', radio: 'radio', rsl: 'rsl' }

/** A junction carries the Systemcore's positive lead: PDH -> connector -> Systemcore. */
function throughJunction(d: DeviceDef): Project {
  let p = baseRobot()
  p = { ...p, nodes: [...p.nodes, node(DUT, d.id, 90, 10)], wires: p.wires.filter(w => !(w.from[1] === 'ch20_pos' && w.to[0] === 'rio')) }
  p = wire(p, ['pdh', 'ch20_pos'], [DUT, d.ports[0]!.id])
  return wire(p, [DUT, d.ports[1]!.id], ['rio', 'pos'])
}

/** Puts CAN device `id` between the Systemcore and the PDH; a device with a single pair is the end of the bus. */
function onCan(p: Project, d: DeviceDef, id: string): Project {
  const pairs = portsOf(d, 'can_h').length
  if (d.role === 'can_bridge') {
    for (const s of ['h', 'l']) p = wire(p, ['rio', `can_${s}_s0`], ['pdh', `can_${s}_1`])
    return wire(p, [id, 'usb'], ['rio', 'usb0'])
  }
  // In id order, so "_1" is the incoming pair and "_2" the outgoing one whatever order the file lists them in.
  const byId = (a: PortDef, b: PortDef) => a.id.localeCompare(b.id)
  const [h1, h2] = portsOf(d, 'can_h').sort(byId), [l1, l2] = portsOf(d, 'can_l').sort(byId)
  if (pairs > 1) {
    p = wire(p, ['rio', 'can_h_s0'], [id, h1!.id])
    p = wire(p, ['rio', 'can_l_s0'], [id, l1!.id])
    p = wire(p, [id, h2!.id], ['pdh', 'can_h_1'])
    return wire(p, [id, l2!.id], ['pdh', 'can_l_1'])
  }
  // One terminal per line that takes two wires: chained through it.
  if (h1!.maxWires === 2) {
    p = wire(p, ['rio', 'can_h_s0'], [id, h1!.id])
    p = wire(p, ['rio', 'can_l_s0'], [id, l1!.id])
    p = wire(p, [id, h1!.id], ['pdh', 'can_h_1'])
    return wire(p, [id, l1!.id], ['pdh', 'can_l_1'])
  }
  // A single pair without a terminator hangs off a splice: the PDH keeps the end of the chain.
  if (!d.canTermination && d.role === 'motor_controller') return spliced(p, id, 'pdh')
  // End of the chain: Systemcore -> PDH (termination off) -> device.
  for (const s of ['h', 'l']) p = wire(p, ['rio', `can_${s}_s0`], ['pdh', `can_${s}_1`])
  p = wire(p, ['pdh', 'can_h_2'], [id, h1!.id])
  p = wire(p, ['pdh', 'can_l_2'], [id, l1!.id])
  return { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
}

/** Powers node `id` from PDH channel 0, or from the Systemcore's 3.3 V when the device does not take 12 V. */
function powered(p: Project, d: DeviceDef, id: string): Project {
  const pos = powerInput(d)
  // A two-wire switch takes its ground only.
  if (!pos) return d.ports.some(x => x.id === 'com') ? wire(p, ['rio', 'io0_gnd'], [id, 'com']) : p
  if (d.supply && d.supply[1] < 12) {
    if (d.ports.some(x => x.id === 'sda')) {
      p = wire(p, ['rio', 'i2c0_3v3'], [id, pos.id])
      return wire(p, ['rio', 'i2c0_gnd'], [id, partnerPort(d, pos.id)!])
    }
    // A load that is not a sensor, or a sensor that needs more than 3.3 V, takes 5 V from a VRM output.
    if (d.category !== 'sensor' || d.supply[0] > 3.3) {
      // A coprocessor draws more than a VRM output gives: it gets the buck converter.
      const [reg, out] = d.role === 'coprocessor' ? ['zinc_v', 'out_5v'] : ['vrm', 'out_5v_2a']
      p = { ...p, nodes: [...p.nodes, node('reg', reg, 100, 30)] }
      p = wire(p, ['pdh', 'ch22_pos'], ['reg', 'pos'], true)
      p = wire(p, ['reg', `${out}_pos`], [id, pos.id])
      return wire(p, ['reg', `${out}_neg`], [id, partnerPort(d, pos.id)!])
    }
    portsOf(d, 'power_pos').forEach((x, i) => {
      p = wire(p, ['rio', `io${i}_3v3`], [id, x.id])
      p = wire(p, ['rio', `io${i}_gnd`], [id, partnerPort(d, x.id)!])
    })
    return p
  }
  // Thin leads (thinner than 18 AWG) may not sit behind a PDH fuse (R622): they are fed by a VRM output.
  if (pos.awg && pos.awg[0] > 18) {
    p = { ...p, nodes: [...p.nodes, node('reg', 'vrm', 100, 30)] }
    p = wire(p, ['pdh', 'ch22_pos'], ['reg', 'pos'], true)
    p = wire(p, ['reg', 'out_12v_2a_pos'], [id, pos.id])
    return wire(p, ['reg', 'out_12v_2a_neg'], [id, partnerPort(d, pos.id)!])
  }
  return wire(p, ['pdh', 'ch00_pos'], [id, pos.id], true)
}

/** A part of the air system on a REV Pneumatic Hub, with the compressor and what stops it. */
function air(d: DeviceDef): Project {
  const hub = catalog.ph!
  let p = baseRobot(true)
  p = { ...p, nodes: [...p.nodes, node('mod', 'ph', 100, 10, { canId: 10 }), node(DUT, d.id, 80, 10)] }
  p = onCan(powered(p, hub, 'mod'), hub, 'mod')
  const comp = d.role === 'compressor' ? DUT : 'comp'
  if (comp !== DUT) p = { ...p, nodes: [...p.nodes, node(comp, 'compressor', 100, 30)] }
  p = wire(p, ['mod', 'comp_pos'], [comp, 'pos'], true)
  if (d.role === 'pressure_sensor') {
    p = wire(wire(p, ['mod', 'analog0'], [DUT, 'sig']), ['mod', 'analog0_5v'], [DUT, 'pos'])
    return suggestFuses(wire(p, ['mod', 'analog0_gnd'], [DUT, 'neg']))
  }
  const psw = d.role === 'pressure_switch' ? DUT : 'psw'
  if (psw !== DUT) p = { ...p, nodes: [...p.nodes, node(psw, 'pressure_switch', 80, 30)] }
  p = wire(wire(p, ['mod', 'psw_1'], [psw, 'a']), ['mod', 'psw_2'], [psw, 'b'])
  if (d.role === 'solenoid') portsOf(d, 'power_pos').forEach((x, i) => { p = wire(p, ['mod', `sol${i}_pos`], [DUT, x.id], true) })
  return suggestFuses(p)
}

/**
 * The happy path for one device: powered from a PDH channel with a suggested fuse, CAN chained and terminated, motors on
 * a controller (`controller`), signals on Systemcore Smart I/O, Ethernet on the radio.
 */
export function deviceRobot(deviceId: string, controller = 'spark_max'): Project {
  const d = catalog[deviceId]!
  if (deviceId in IN_BASE) return baseRobot()
  if (d.role === 'pd') return baseRobot(false, 'systemcore', deviceId)
  if (d.role === 'radio') return baseRobot(false, 'systemcore', 'pdh', deviceId)
  if (d.role === 'controller') return baseRobot(false, deviceId)
  if (d.role === 'junction') return throughJunction(d)
  const hasCan = portsOf(d, 'can_h').length > 0
  // A motor has no CAN itself, but its controller takes the Systemcore's line.
  let p = baseRobot(hasCan || d.role === 'motor')
  p = { ...p, nodes: [...p.nodes, node(DUT, d.id, 80, 10, { ...(hasCan ? { canId: 10 } : {}), ...(d.canTermination === 'switch' ? { termination: true } : {}) })] }
  if (d.role === 'motor') {
    const c = catalog[controller]!
    p = { ...p, nodes: [...p.nodes, node('ctl', c.id, 100, 10, { canId: 11 })] }
    p = powered(p, c, 'ctl')
    p = onCan(p, c, 'ctl')
    // The leads of a brushed motor go to A and B of a three-phase controller.
    const outs: Record<string, string> = c.brushed ? {} : { m_pos: 'a', m_neg: 'b' }
    for (const ph of portsOf(d, 'motor_phase')) p = wire(p, ['ctl', outs[ph.id] ?? ph.id], [DUT, ph.id])
    if (d.ports.some(x => x.id === 'jst') && c.ports.some(x => x.id === 'jst')) p = wire(p, ['ctl', 'jst'], [DUT, 'jst'])
    return suggestFuses(p)
  }
  if (['compressor', 'solenoid', 'pressure_switch', 'pressure_sensor'].includes(d.role ?? '')) return air(d)
  if (d.role === 'servo') {
    // A Systemcore does not power servos: a Servo Power Module does.
    p = { ...p, nodes: [...p.nodes, node('spm', 'servo_power_module', 100, 10)] }
    p = wire(p, ['pdh', 'ch00_pos'], ['spm', 'pos'], true)
    p = wire(wire(p, ['rio', 'io0'], ['spm', 'in0']), ['rio', 'io0_gnd'], ['spm', 'in0_gnd'])
    return suggestFuses(wire(wire(p, ['spm', 'servo0'], [DUT, 'sig']), ['spm', 'servo0_pos'], [DUT, 'pos'], true))
  }
  p = powered(p, d, DUT)
  if (hasCan) p = onCan(p, d, DUT)
  if (d.integratedMotor !== true && d.role === 'motor_controller') {
    const motor = d.brushed ? 'cim' : d.id === 'talon_fxs' ? 'minion' : controller === 'spark_flex' || d.id === 'spark_flex' ? 'neo_vortex' : 'neo'
    p = { ...p, nodes: [...p.nodes, node('mot', motor, 100, 10)] }
    for (const ph of portsOf(d, 'motor_phase')) p = wire(p, [DUT, ph.id], ['mot', ph.id])
    if (motor === 'minion') p = wire(p, [DUT, 'jst'], ['mot', 'jst'])
  }
  const signal = d.role ? undefined : d.ports.find(x => x.kind === 'signal')
  if (d.ports.some(x => x.id === 'sda')) for (const s of ['scl', 'sda']) p = wire(p, ['rio', `i2c0_${s}`], [DUT, s])
  else if (signal) p = wire(p, ['rio', d.id === 'led_strip' ? 'io0' : 'io0'], [DUT, signal.id])
  if (d.role === 'usb_camera' || d.role === 'mxp_board') p = wire(p, ['rio', 'usb0'], [DUT, 'usb'])
  // The injector sits between the controller and the radio's RIO port, in place of the direct cable.
  if (d.role === 'poe_injector') {
    p = { ...p, wires: p.wires.filter(w => !(w.from[1] === 'ethernet' && w.to[1] === 'rio')) }
    p = wire(p, ['rio', 'ethernet'], [DUT, 'data'])
    return suggestFuses(wire(p, [DUT, 'poe'], ['radio', 'rio']))
  }
  const eth = d.ports.find(x => x.kind === 'ethernet')
  if (eth) p = wire(p, ['radio', 'aux1'], [DUT, eth.id])
  return suggestFuses(p)
}

/** The route of a wire as drawn (canvas px): automatic wires take the plain orthogonal route, without avoiding parts. */
export function lineOf(p: Project, w: Wire): Pt[] {
  const end = (r: PortRef) => {
    const n = p.nodes.find(x => x.id === r[0])!, def = catalog[n.device]!
    const turned = n.rotation === 90 || n.rotation === 270
    const at = portPosition(n, def, r[1])
    return { p: { x: at.x * CELL, y: at.y * CELL }, dir: portDir({ x: at.x - n.x, y: at.y - n.y }, turned ? def.height : def.width, turned ? def.width : def.height) }
  }
  const [s, t] = [end(w.from), end(w.to)]
  return route(s.p, s.dir, t.p, t.dir, w.waypoints.map(([x, y]) => ({ x: x * CELL, y: y * CELL })))
}
export const linesOf = (p: Project) => new Map(p.wires.map(w => [w.id, lineOf(p, w)]))
