import { describe, expect, test } from 'bun:test'
import { catalog } from '../catalog'
import { deviceRobot } from '../catalog/testProject'
import { buildGuide } from '../guide'
import { addWire } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { dropWire, referenceRobot, setSlot } from './fixtures'
import { buildNets } from './nets'
import { traceFeeds } from './power'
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
  const mz = () => wire(bench(node('s', 'mz80')), [['s', 'out'], ['rio', 'io3']])

  test('a signal without supply is an error; on the 3.3V pin it is too; with 5V from a VRM it is clean', () => {
    expect(about(mz(), 's').map(f => f.severity)).toEqual(['error'])
    expect(about(wire(mz(), [['s', 'pos'], ['rio', 'io3_3v3']], [['s', 'neg'], ['rio', 'io3_gnd']]), 's').some(f => f.message.includes('3,3V'))).toBe(true)
    expect(validate(deviceRobot('mz80'))).toEqual([])
  })
  test('a two-wire limit switch needs ground only', () => {
    const p = wire(bench(node('s', 'limit_switch')), [['s', 'no'], ['rio', 'io3']])
    expect(about(p, 's').map(f => f.severity)).toEqual(['error'])
    expect(validate(wire(p, [['s', 'com'], ['rio', 'io3_gnd']]))).toEqual([])
  })
  test('the break beam emitter needs its own supply', () => {
    const p = wire(bench(node('s', 'ir_break_beam')), [['s', 'out'], ['rio', 'io3']],
      [['s', 'pos'], ['rio', 'io3_3v3']], [['s', 'neg'], ['rio', 'io3_gnd']])
    expect(about(p, 's').map(f => f.severity)).toEqual(['error'])
  })
  test('header power and ground wires default to 22 AWG', () => {
    const p = wire(bench(node('s', 'mz80')), [['s', 'pos'], ['rio', 'io3_3v3']], [['s', 'neg'], ['rio', 'io3_gnd']])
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
    expect(about(dry, 'zzdut').some(f => f.severity === 'error' && f.rule === 'R610 (2026)')).toBe(true)
  })
})

test('a LaserCAN needs more than the 3.3V of a Systemcore pin', () => {
  const p = deviceRobot('lasercan')
  const dry = { ...p, wires: p.wires.filter(w => !(w.to[0] === 'zzdut' && ['pos', 'neg'].includes(w.to[1]))) }
  expect(dry.wires.length).toBe(p.wires.length - 2)
  expect(validate(wire(dry, [['rio', 'io3_3v3'], ['zzdut', 'pos']], [['rio', 'io3_gnd'], ['zzdut', 'neg']])).map(f => [f.severity, f.message.includes('3,3V')])).toEqual([['error', true]])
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
    let p = wire(bench(node('s', 'led_strip')), [['pdh', 'ch02_pos'], ['s', 'pos']], [['pdh', 'ch02_neg'], ['s', 'neg']], [['rio', 'io0'], ['s', 'din']])
    p = setSlot(p, 'pdh', 'ch02', 10)
    expect(about(p, 's').some(f => f.severity === 'error' && f.message.includes('12V'))).toBe(true)
  })
  test('the roboRIO 5V pin cannot feed it', () => {
    const p = wire(bench(node('s', 'led_strip')), [['rio', 'io3_3v3'], ['s', 'pos']], [['rio', 'io3_gnd'], ['s', 'neg']], [['rio', 'io0'], ['s', 'din']])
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
    expect(about(dropWire(p, ['rio', 'io0'], ['zzdut', 'din']), 'zzdut').map(f => f.severity)).toEqual(['warning'])
  })
})

describe('colour sensor', () => {
  test('swapped SDA and SCL is an error', () => {
    let p = deviceRobot('rev_color_v3')
    p = dropWire(dropWire(p, ['rio', 'i2c0_sda'], ['zzdut', 'sda']), ['rio', 'i2c0_scl'], ['zzdut', 'scl'])
    p = wire(p, [['rio', 'i2c0_sda'], ['zzdut', 'scl']], [['rio', 'i2c0_scl'], ['zzdut', 'sda']])
    expect(about(p, 'zzdut').map(f => f.severity)).toEqual(['error', 'error'])
  })
  test('a 5V supply is too much for it', () => {
    let p = dropWire(dropWire(deviceRobot('rev_color_v3'), ['rio', 'i2c0_3v3'], ['zzdut', 'pos']), ['rio', 'i2c0_gnd'], ['zzdut', 'neg'])
    p = { ...p, nodes: [...p.nodes, node('v', 'vrm')] }
    p = wire(p, [['pdh', 'ch22_pos'], ['v', 'pos']], [['pdh', 'ch22_neg'], ['v', 'neg']], [['v', 'out_5v_2a_pos'], ['zzdut', 'pos']], [['v', 'out_5v_2a_neg'], ['zzdut', 'neg']])
    expect(about(p, 'zzdut').some(f => f.message.includes('5V'))).toBe(true)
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

describe('PhotonVision setup', () => {
  const PARTS = ['zinc_v', 'raspberry_pi_5', 'jetson_orin_nano', 'arducam_ov9281']
  test.each(PARTS)('%s wired the normal way has no findings at all', (id) => {
    expect(validate(deviceRobot(id))).toEqual([])
  })

  const pi = () => deviceRobot('raspberry_pi_5')
  const without = (p: Project, ...ports: string[]) => ({ ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => r[0] === 'zzdut' && ports.includes(r[1]))) })

  test('the converter output feeds the Pi at its 4 A rating, without the VRM breaker rule', () => {
    const p = setSlot(pi(), 'pdh', 'ch22', 40)
    expect(validate(p).map(f => f.rule)).not.toContain('R621 (2026)')
    const feed = traceFeeds(p, buildNets(p)).find(f => f.sourceNodeId === 'reg')!
    expect([feed.amps, feed.loadNodeIds]).toEqual([4, ['zzdut']])
  })
  test('a Pi on 12V or on a Systemcore 3.3V pin is an error', () => {
    const bare = without(pi(), 'pos', 'neg')
    const twelve = setSlot(wire(bare, [['pdh', 'ch02_pos'], ['zzdut', 'pos']], [['pdh', 'ch02_neg'], ['zzdut', 'neg']]), 'pdh', 'ch02', 10)
    expect(about(twelve, 'zzdut').some(f => f.severity === 'error' && f.message.includes('12V'))).toBe(true)
    const rail = wire(bare, [['rio', 'io3_3v3'], ['zzdut', 'pos']], [['rio', 'io3_gnd'], ['zzdut', 'neg']])
    expect(about(rail, 'zzdut').some(f => f.severity === 'error' && f.message.includes('3,3V'))).toBe(true)
  })
  test('a coprocessor reaches the radio directly or through the switch', () => {
    const off = without(pi(), 'ethernet')
    expect(about(off, 'zzdut').some(f => f.severity === 'error' && f.message.includes('Ethernet'))).toBe(true)
    let p: Project = { ...off, nodes: [...off.nodes, node('sw', 'network_switch')] }
    p = wire(p, [['sw', 'eth1'], ['radio', 'aux1']], [['sw', 'eth2'], ['zzdut', 'ethernet']])
    expect(about(p, 'zzdut')).toEqual([])
  })
  test('a camera off USB is a warning; on a coprocessor USB port it is clean', () => {
    const p = bench(node('cam', 'arducam_ov9281'), node('pc', 'raspberry_pi_5'))
    expect(about(p, 'cam').map(f => f.severity)).toEqual(['warning'])
    expect(about(wire(p, [['cam', 'usb'], ['pc', 'usb0']]), 'cam')).toEqual([])
  })
  test('an LED strip on the converter is limited by its 4 A', () => {
    let p = bench(node('reg', 'zinc_v'), node('s', 'led_strip', { leds: 100 }))
    p = wire(p, [['pdh', 'ch02_pos'], ['reg', 'pos']], [['pdh', 'ch02_neg'], ['reg', 'neg']],
      [['reg', 'out_5v_pos'], ['s', 'pos']], [['reg', 'out_5v_neg'], ['s', 'neg']])
    p = setSlot(p, 'pdh', 'ch02', 10)
    expect(about(p, 's').some(f => f.severity === 'warning' && f.message.includes('4A'))).toBe(true)
    expect(about(p, 's').some(f => f.message.includes('12V'))).toBe(false)
  })
  test('the guide lists the converter outputs as regulator outputs', () => {
    expect(buildGuide(pi()).find(s => s.id === 'regulators')?.title).toBe('Regülatör çıkışları')
  })
})
