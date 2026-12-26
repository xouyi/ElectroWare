import { describe, expect, test } from 'bun:test'
import { catalog } from '../catalog'
import { deviceRobot } from '../catalog/testProject'
import { buildGuide } from '../guide'
import { addWire } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { dropWire, referenceRobot, setSlot } from './fixtures'
import { validate } from './validate'

const node = (id: string, device: string, extra: Partial<ProjectNode> = {}): ProjectNode =>
  ({ id, device, x: 100, y: 0, rotation: 0, ...extra })
const bench = (...nodes: ProjectNode[]): Project => {
  const p = referenceRobot()
  return { ...p, nodes: [...p.nodes, ...nodes] }
}
const wire = (p: Project, ...pairs: [PortRef, PortRef][]) => pairs.reduce((q, [a, b]) => addWire(q, a, b, false), p)
const about = (p: Project, id: string) => validate(p).filter(f => f.nodeIds.includes(id))

const NEW = ['mz80', 'rev_magnetic_limit', 'limit_switch', 'ir_break_beam', 'canrange', 'lasercan', 'led_strip', 'candle',
  'rev_color_v3', 'talon_fxs', 'minion']

test.each(NEW)('%s wired the normal way has no findings at all', (id) => {
  expect(validate(deviceRobot(id, id === 'minion' ? 'talon_fxs' : undefined))).toEqual([])
})

describe('DIO sensors', () => {
  const mz = () => wire(bench(node('s', 'mz80')), [['s', 'out'], ['rio', 'dio3']])

  test('a signal without supply is an error; with 5V and GND it is clean', () => {
    expect(about(mz(), 's').map(f => f.severity)).toEqual(['error'])
    expect(validate(wire(mz(), [['s', 'pos'], ['rio', 'dio3_5v']], [['s', 'neg'], ['rio', 'dio3_gnd']]))).toEqual([])
  })
  test('a two-wire limit switch needs ground only', () => {
    const p = wire(bench(node('s', 'limit_switch')), [['s', 'no'], ['rio', 'dio3']])
    expect(about(p, 's').map(f => f.severity)).toEqual(['error'])
    expect(validate(wire(p, [['s', 'com'], ['rio', 'dio3_gnd']]))).toEqual([])
  })
  test('the break beam emitter needs its own supply', () => {
    const p = wire(bench(node('s', 'ir_break_beam')), [['s', 'out'], ['rio', 'dio3']],
      [['s', 'pos'], ['rio', 'dio3_5v']], [['s', 'neg'], ['rio', 'dio3_gnd']])
    expect(about(p, 's').map(f => f.severity)).toEqual(['error'])
  })
  test('header power and ground wires default to 22 AWG', () => {
    const p = wire(bench(node('s', 'mz80')), [['s', 'pos'], ['rio', 'dio3_5v']], [['s', 'neg'], ['rio', 'dio3_gnd']])
    expect(p.wires.slice(-2).map(w => w.awg)).toEqual([22, 22])
  })
})

describe('CAN distance sensors', () => {
  test('a CANrange at the unterminated end of the chain is flagged', () => {
    const p = deviceRobot('canrange')
    const end = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
    expect(validate(end).some(f => f.severity === 'error' && /sonlandırma/.test(f.message))).toBe(true)
  })
  test('an unpowered CANrange is flagged', () => {
    const p = deviceRobot('canrange')
    const dry = { ...p, wires: p.wires.filter(w => !(w.to[0] === 'zzdut' && ['pos', 'neg'].includes(w.to[1]))) }
    expect(about(dry, 'zzdut').some(f => f.severity === 'error' && f.rule === 'R610')).toBe(true)
  })
})

test('a LaserCAN runs from a roboRIO 5V pin', () => {
  const p = deviceRobot('lasercan')
  const dry = { ...p, wires: p.wires.filter(w => !(w.to[0] === 'zzdut' && ['pos', 'neg'].includes(w.to[1]))) }
  expect(dry.wires.length).toBe(p.wires.length - 2)
  expect(validate(wire(dry, [['rio', 'dio3_5v'], ['zzdut', 'pos']], [['rio', 'dio3_gnd'], ['zzdut', 'neg']]))).toEqual([])
})

describe('LED strip', () => {
  test('more LEDs than the supply output can light is a warning', () => {
    const p = deviceRobot('led_strip')
    const long = { ...p, nodes: p.nodes.map(n => n.id === 'zzdut' ? { ...n, leds: 200 } : n) }
    const found = about(long, 'zzdut')
    expect(found.map(f => f.severity)).toEqual(['warning'])
    expect(found[0]!.message).toContain('12')
  })
  test('12V on the strip is an error', () => {
    let p = wire(bench(node('s', 'led_strip')), [['pdh', 'ch02_pos'], ['s', 'pos']], [['pdh', 'ch02_neg'], ['s', 'neg']], [['rio', 'pwm0'], ['s', 'din']])
    p = setSlot(p, 'pdh', 'ch02', 10)
    expect(about(p, 's').some(f => f.severity === 'error' && f.message.includes('12V'))).toBe(true)
  })
  test('the roboRIO 5V pin cannot feed it', () => {
    const p = wire(bench(node('s', 'led_strip')), [['rio', 'dio3_5v'], ['s', 'pos']], [['rio', 'dio3_gnd'], ['s', 'neg']], [['rio', 'pwm0'], ['s', 'din']])
    expect(about(p, 's').map(f => f.severity)).toEqual(['error'])
  })
  test('fed and driven by a CANdle it is clean', () => {
    const p = deviceRobot('candle')
    const q = wire({ ...p, nodes: [...p.nodes, node('s', 'led_strip')] },
      [['zzdut', 'out_5v_pos'], ['s', 'pos']], [['zzdut', 'out_5v_neg'], ['s', 'neg']], [['zzdut', 'dout'], ['s', 'din']])
    expect(validate(q)).toEqual([])
    expect(buildGuide(q).find(s => s.id === 'leds')?.items.length).toBe(3)
  })
  test('without a data wire it is a warning', () => {
    const p = deviceRobot('led_strip')
    expect(about(dropWire(p, ['rio', 'pwm0'], ['zzdut', 'din']), 'zzdut').map(f => f.severity)).toEqual(['warning'])
  })
})

describe('colour sensor', () => {
  test('swapped SDA and SCL is an error', () => {
    let p = deviceRobot('rev_color_v3')
    p = dropWire(dropWire(p, ['rio', 'i2c0_sda'], ['zzdut', 'sda']), ['rio', 'i2c0_scl'], ['zzdut', 'scl'])
    p = wire(p, [['rio', 'i2c0_sda'], ['zzdut', 'scl']], [['rio', 'i2c0_scl'], ['zzdut', 'sda']])
    expect(about(p, 'zzdut').map(f => f.severity)).toEqual(['error', 'error'])
  })
  test('the 5V DIO pin is too much for it', () => {
    const p = dropWire(deviceRobot('rev_color_v3'), ['rio', 'i2c0_3v3'], ['zzdut', 'pos'])
    expect(about(wire(p, [['rio', 'dio3_5v'], ['zzdut', 'pos']]), 'zzdut').some(f => f.message.includes('5V'))).toBe(true)
  })
})

describe('Talon FXS and Minion', () => {
  test('a Minion without its sensor cable is an error', () => {
    const p = dropWire(deviceRobot('minion', 'talon_fxs'), ['ctl', 'jst'], ['zzdut', 'jst'])
    expect(about(p, 'zzdut').map(f => f.severity)).toEqual(['error'])
  })
  test('a Minion on a SPARK MAX is an error', () => {
    expect(about(deviceRobot('minion', 'spark_max'), 'zzdut').some(f => f.severity === 'error')).toBe(true)
  })
  test('phase wires carry the Minion colours', () => {
    expect(catalog.minion!.ports.filter(p => p.kind === 'motor_phase').map(p => p.label)).toEqual(['A (red)', 'B (black)', 'C (white)'])
  })
})
