import { describe, expect, test } from 'bun:test'
import { catalog } from '../catalog'
import { buildGuide, guideMarkdown } from '../guide'
import { routeAll } from '../routeAll'
import { addWire, parseProject } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { dropWire, referenceRobot, setSlot } from './fixtures'
import { suggestFuses } from './fuses'
import { competitionRobot } from './guideSchematics'
import { litStrips } from './lit'
import { systemcoreRobot } from './systemcoreFixtures'
import { validate } from './validate'

const PREVIEW = '2027 önizlemesi'
const add = (p: Project, ...nodes: [string, string, Partial<ProjectNode>?][]): Project =>
  ({ ...p, nodes: [...p.nodes, ...nodes.map(([id, device, extra], i) => ({ id, device, x: 120 + i * 20, y: 60, rotation: 0 as const, ...extra }))] })
const wire = (p: Project, a: PortRef, b: PortRef, paired = false) => {
  const next = addWire(p, a, b, paired)
  expect(next).not.toBe(p)
  return next
}
const both = (p: Project, a: string, as: string, b: string, bs: string) =>
  ['h', 'l'].reduce((q, s) => wire(q, [a, `can_${s}${as}`], [b, `can_${s}${bs}`]), p)
/** Findings besides the season notice every Systemcore robot gets. */
const rest = (p: Project) => validate(p).filter(f => !(f.rule === 'R701' && f.severity === 'warning'))
const fed = (p: Project, src: PortRef, neg: PortRef) =>
  wire(wire(dropWire(dropWire(p, ['pdh', 'ch20_pos'], ['sc', 'pos']), ['pdh', 'ch20_neg'], ['sc', 'neg']), src, ['sc', 'pos']), neg, ['sc', 'neg'])

test('the Systemcore robot has only the season notice, and it does not block', () => {
  const p = systemcoreRobot()
  expect(rest(p)).toEqual([])
  const f = validate(p)
  expect(f.map(x => [x.severity, x.rule, x.nodeIds])).toEqual([['warning', 'R701', ['sc']]])
  expect(f[0]!.message).toContain('2026')
  expect(validate(systemcoreRobot('en'), 'en')[0]!.message).toContain('not legal in official 2026 matches')
  expect(p.wires.every(w => !w.waypoints.length)).toBe(true)
  expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
})

test.each(['tr', 'en'] as const)('the competition robot (%s) has only the season notice, lights its strip and lays out', (lang) => {
  const p = competitionRobot(lang)
  expect(validate(p, lang).map(x => [x.severity, x.rule, x.nodeIds])).toEqual([['warning', 'R701', ['sc']]])
  expect([...litStrips(p)]).toEqual(['strip'])
  expect(routeAll(p).size).toBe(p.wires.filter(w => !w.virtual).length)
  expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
})

test('a roboRIO robot gets no season notice', () => { expect(validate(referenceRobot())).toEqual([]) })

test('a roboRIO and a Systemcore together break R701', () => {
  const f = validate(add(systemcoreRobot(), ['rio', 'roborio'])).filter(x => x.rule === 'R701' && x.severity === 'error')
  expect(f).toHaveLength(1)
  expect(f[0]!.nodeIds.sort()).toEqual(['rio', 'sc'])
})

describe('power', () => {
  test('an empty channel is suggested 10 A', () => {
    const p = suggestFuses(setSlot(systemcoreRobot(), 'pdh', 'ch20', undefined))
    expect(p.nodes.find(n => n.id === 'pdh')!.slots!.ch20).toBe(10)
  })
  test('another fuse, the switched channel and a shared channel are preview warnings', () => {
    const f = rest(setSlot(systemcoreRobot(), 'pdh', 'ch20', 15))
    expect(f.filter(x => x.rule === PREVIEW).map(x => x.severity)).toEqual(['warning'])
    const sw = rest(setSlot(fed(systemcoreRobot(), ['pdh', 'ch23_pos'], ['pdh', 'ch23_neg']), 'pdh', 'ch23', 10))
    expect(sw.map(x => [x.severity, x.rule])).toEqual([['warning', PREVIEW]])
    expect(sw[0]!.message).toContain('anahtarlı')
  })
  test('unpowered is an error', () => {
    const p = dropWire(systemcoreRobot(), ['pdh', 'ch20_pos'], ['sc', 'pos'])
    expect(rest(p).some(x => x.severity === 'error' && x.rule === PREVIEW && x.nodeIds.includes('sc'))).toBe(true)
  })
  test.each(['out_12v_2a', 'out_5v_2a'])('a regulator output (%s) is an error', (out) => {
    let p = add(systemcoreRobot(), ['vrm', 'vrm'])
    p = setSlot(wire(p, ['pdh', 'ch22_pos'], ['vrm', 'pos'], true), 'pdh', 'ch22', 10)
    p = fed(p, ['vrm', `${out}_pos`], ['vrm', `${out}_neg`])
    const f = rest(p).filter(x => x.nodeIds.includes('sc'))
    expect(f.map(x => [x.severity, x.rule])).toEqual([['error', PREVIEW]])
    expect(f[0]!.message).toContain('regülatör')
  })
})

describe('Ethernet and RSL', () => {
  const moved = (port: string) => wire(dropWire(systemcoreRobot(), ['sc', 'ethernet'], ['radio', 'rio']), ['sc', 'ethernet'], ['radio', port])
  test('RIO is right, AUX is a warning, DS and nothing are errors', () => {
    expect(rest(moved('aux1')).map(x => [x.severity, x.rule])).toEqual([['warning', PREVIEW]])
    expect(rest(moved('ds')).map(x => [x.severity, x.rule])).toEqual([['error', PREVIEW]])
    expect(rest(dropWire(systemcoreRobot(), ['sc', 'ethernet'], ['radio', 'rio'])).map(x => x.severity)).toEqual(['error'])
  })
  test('the RSL must be on the Systemcore RSL port, in the right order', () => {
    const f = rest(dropWire(systemcoreRobot(), ['sc', 'rsl_s'], ['rsl', 'lb']))
    expect(f.map(x => x.rule)).toEqual([PREVIEW])
    expect(f[0]!.message).toContain('Systemcore RSL portunun + ucunu')
    // The jumper is a rule about the lamp itself.
    expect(rest(dropWire(systemcoreRobot(), ['rsl', 'la'], ['rsl', 'lb'])).map(x => x.rule)).toEqual(['R709'])
  })
})

describe('CAN', () => {
  /** A second chain on S1: Systemcore -> Pigeon -> terminator. */
  const twoBuses = (term = true) => {
    let p = add(systemcoreRobot(), ['cc', 'pigeon2', { canId: 10 }], ...(term ? [['t', 'can_terminator'] as [string, string]] : []))
    p = setSlot(wire(p, ['pdh', 'ch22_pos'], ['cc', 'pos'], true), 'pdh', 'ch22', 10)
    p = both(p, 'sc', '_s1', 'cc', '_1')
    return term ? both(p, 'cc', '_2', 't', '') : p
  }
  const canOnly = (p: Project) => rest(p).filter(x => /CAN/.test(x.message))
  test('two buses are checked on their own, each needing two terminations', () => {
    expect(canOnly(twoBuses())).toEqual([])
    const f = canOnly(twoBuses(false))
    expect(f).toHaveLength(1)
    expect(f[0]!.message).toContain('Systemcore S1')
  })
  test('joining two Systemcore buses is an error', () => {
    const f = canOnly(both(systemcoreRobot(), 'pdh', '_2', 'sc', '_s3'))
    expect(f.filter(x => x.severity === 'error').map(x => x.nodeIds)).toEqual([['sc']])
    expect(f[0]!.message).toContain('S0, S3')
  })
  test('a device on no bus is reported', () => {
    const p = systemcoreRobot()
    const f = canOnly({ ...p, wires: p.wires.filter(w => !(w.from[0] === 'sc' && /^can_/.test(w.from[1]))) })
    expect(f.filter(x => x.severity === 'error').flatMap(x => x.nodeIds).sort()).toEqual(['kr1', 'sm1'])
  })
  test('a CANivore works from any USB-A port and needs one', () => {
    const base = add(systemcoreRobot(), ['civ', 'canivore', { termination: true }], ['t', 'can_terminator'])
    const p = both(base, 'civ', '', 't', '')
    expect(rest(p).some(x => x.rule === PREVIEW && /USB/.test(x.message))).toBe(true)
    expect(rest(wire(p, ['civ', 'usb'], ['sc', 'usb2'])).filter(x => x.severity === 'error')).toEqual([])
  })
  test('the guide walks each bus separately', () => {
    const g = buildGuide(twoBuses())
    const can = g.filter(s => s.id.startsWith('can'))
    expect(can.map(s => s.title)).toEqual(['CAN zinciri: Systemcore S0', 'CAN zinciri: Systemcore S1'])
    expect(can.map(s => s.wireIds.length)).toEqual([6, 4])
  })
})

describe('Smart I/O', () => {
  test('a 5 V-only part on the 3.3 V pin is an error', () => {
    const d = catalog.through_bore_encoder!
    const was = d.supply
    d.supply = [5, 5]
    try {
      const f = rest(systemcoreRobot())
      expect(f.map(x => [x.severity, x.nodeIds])).toEqual([['error', ['enc']]])
      expect(f[0]!.message).toContain('3,3V')
    } finally { d.supply = was }
  })
  test('a 12 V device on the 3.3 V pin is an error', () => {
    const p = add(systemcoreRobot(), ['cc', 'cancoder', { canId: 20 }])
    expect(rest(wire(p, ['sc', 'io1_3v3'], ['cc', 'pos'])).some(x => x.severity === 'error' && x.nodeIds.includes('cc') && x.message.includes('3,3V'))).toBe(true)
  })
  test('quadrature channels sit on a port pair with A on the lower port', () => {
    const quad = (a: string, b: string) => {
      const p = dropWire(systemcoreRobot(), ['sc', 'io0'], ['enc', 'abs'])
      return rest(wire(wire(p, ['sc', a], ['enc', 'enc_a']), ['sc', b], ['enc', 'enc_b']))
    }
    expect(quad('io2', 'io3')).toEqual([])
    for (const [a, b] of [['io1', 'io2'], ['io3', 'io2']] as const) expect(quad(a, b).map(x => [x.severity, x.nodeIds])).toEqual([['error', ['enc', 'sc']]])
  })
})

test('no text about a Systemcore robot names the roboRIO as its controller', () => {
  for (const lang of ['tr', 'en'] as const) {
    const bare = { ...systemcoreRobot(lang), wires: [] }
    const texts = [...validate(bare, lang).filter(f => f.rule !== 'R701').map(f => f.message), guideMarkdown('', buildGuide(systemcoreRobot(lang), lang)).split(/## (Kaynaklar|Sources)/)[0]!]
    for (const t of texts) expect(t).not.toMatch(/roboRIO/)
  }
})
