import { describe, expect, test } from 'bun:test'
import { deviceRobot } from '../catalog/testProject'
import { buildGuide } from '../guide'
import { addWire } from '../project'
import type { PortRef, Project } from '../project'
import { dropWire, referenceRobot, setSlot } from './fixtures'
import { validate } from './validate'

const wire = (p: Project, ...pairs: [PortRef, PortRef][]) => pairs.reduce((q, [a, b]) => addWire(q, a, b, true), p)
const errors = (p: Project) => validate(p).filter(f => f.severity === 'error')
const rules = (p: Project) => errors(p).map(f => f.rule)

// The reference robot with its radio moved onto PoE: injector on the radio's channel, controller -> injector -> RIO.
const dataOnly = () => {
  let p = dropWire(referenceRobot(), ['rio', 'ethernet'], ['radio', 'rio'])
  p = { ...p, nodes: [...p.nodes, { id: 'poe', device: 'poe_injector', x: 30, y: 22, rotation: 0 as const }] }
  return wire(p, [['rio', 'ethernet'], ['poe', 'data']], [['poe', 'poe'], ['radio', 'rio']])
}
const radio12 = (p: Project) => dropWire(dropWire(p, ['pdh', 'ch21_pos'], ['radio', 'pos']), ['pdh', 'ch21_neg'], ['radio', 'neg'])
const poeOnly = () => wire(radio12(dataOnly()), [['pdh', 'ch21_pos'], ['poe', 'pos']])
const both = () => setSlot(wire(dataOnly(), [['pdh', 'ch22_pos'], ['poe', 'pos']]), 'pdh', 'ch22', 10)

describe('radio power over a PoE injector', () => {
  test('(1) the radio is powered through the injector alone', () => {
    expect(validate(poeOnly())).toEqual(validate(referenceRobot()))
    expect(errors(deviceRobot('poe_injector'))).toEqual([])
  })
  test('(1) an injector badly fed is an error: R617 channel rules, R616 when not fed', () => {
    expect(rules(setSlot(poeOnly(), 'pdh', 'ch21', 20))).toContain('R617 (2026)')
    const loose = wire(dropWire(dropWire(poeOnly(), ['pdh', 'ch21_pos'], ['poe', 'pos']), ['pdh', 'ch21_neg'], ['poe', 'neg']), [['poe', 'pos'], ['rsl', 'la']])
    expect(rules(loose)).toContain('R616 (2026)')
  })
  test('(2) the controller reaches RIO through the injector, not through half of it', () => {
    expect(rules(poeOnly())).not.toContain('R703 (2026)')
    expect(rules(dropWire(poeOnly(), ['rio', 'ethernet'], ['poe', 'data']))).toEqual(['R703 (2026)'])
    expect(rules(dropWire(both(), ['poe', 'poe'], ['radio', 'rio']))).toEqual(['R703 (2026)'])
  })
  test('(2) an injector used only as a data adapter needs no supply', () => {
    expect(validate(dataOnly())).toEqual(validate(referenceRobot()))
  })
  test('(3) neither 12V nor PoE is still an error', () => {
    const p = radio12(dataOnly())
    expect(errors(p).filter(f => f.nodeIds.includes('radio')).map(f => f.rule)).toEqual(['R616 (2026)'])
  })
  test('(4) fed both ways, on two channels or one spliced, has no finding', () => {
    expect(validate(both())).toEqual(validate(referenceRobot()))
  })
  test('(5) PoE OUT anywhere but the radio RIO port is an error', () => {
    for (const to of [['radio', 'aux1'], ['rio', 'ethernet']] as PortRef[]) {
      const p = dropWire(dropWire(poeOnly(), ['poe', 'poe'], ['radio', 'rio']), ['rio', 'ethernet'], ['poe', 'data'])
      expect(errors(wire(p, [['poe', 'poe'], to])).some(f => f.message.includes('PoE OUT'))).toBe(true)
    }
  })
  test('the guide says what to do at the injector ends, on the radio power step', () => {
    const rio = buildGuide(poeOnly()).find(s => s.id === 'rio')!
    expect(rio.items.some(i => i.wire?.to.ref?.[0] === 'poe' && !!i.wire.to.act)).toBe(true)
  })
})

describe('Orange Pi 5', () => {
  test('12V is an error, Zinc-V 5V is clean', () => {
    const p = deviceRobot('orange_pi_5')
    expect(validate(p).filter(f => f.severity === 'error')).toEqual([])
    const dry = { ...p, wires: p.wires.filter(w => !(w.from[0] === 'reg' && w.to[0] === 'zzdut')) }
    const hot = wire(dry, [['pdh', 'ch00_pos'], ['zzdut', 'pos']])
    expect(errors(hot).some(f => f.nodeIds.includes('zzdut') && f.message.includes('12V'))).toBe(true)
  })
})
