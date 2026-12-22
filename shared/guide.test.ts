import { describe, expect, test } from 'bun:test'
import { referenceRobot, swerveRobot } from './engine/fixtures'
import { buildGuide, guideMarkdown, terminalFact, usedSources } from './guide'
import { emptyProject } from './project'

const ids = (p: ReturnType<typeof buildGuide>) => p.map(s => s.id)

describe('buildGuide', () => {
  test('an empty project asks for parts first', () => {
    const g = buildGuide(emptyProject())
    expect(g).toHaveLength(1)
    expect(g[0]!.items).toEqual([])
    expect(g[0]!.title).toContain('parça')
  })

  test.each([['reference', referenceRobot], ['swerve', swerveRobot]])('%s: ordered steps, each wire exactly once', (_, make) => {
    const p = make()
    const g = buildGuide(p)
    const order = ['mount', 'main', 'fuses', 'branches', 'motors', 'regulators', 'rio', 'can', 'io', 'final']
    const got = ids(g)
    expect(got.map(i => order.indexOf(i))).toEqual([...got.map(i => order.indexOf(i))].sort((a, b) => a - b))
    expect(got[0]).toBe('mount')
    expect(got.at(-1)).toBe('final')
    const wires = g.flatMap(s => s.wireIds).sort()
    expect(wires).toEqual(p.wires.map(w => w.id).sort())
    const itemIds = g.flatMap(s => s.items.map(i => i.id))
    expect(new Set(itemIds).size).toBe(itemIds.length)
  })

  test('reference robot: main path, fuse values and CAN from the roboRIO', () => {
    const g = buildGuide(referenceRobot())
    const step = (id: string) => g.find(s => s.id === id)!
    expect(step('main').wireIds).toHaveLength(3)
    expect(step('fuses').items.some(i => i.text.includes('40 A') && i.text.includes('12 AWG'))).toBe(true)
    expect(step('motors').wireIds).toHaveLength(3)
    expect(step('rio').wireIds.length).toBeGreaterThan(0)
    const can = step('can')
    const first = can.items.find(i => i.wire)!
    expect(first.wire!.from.label).toContain('roboRIO')
    expect(can.items.some(i => i.text.includes('TERM'))).toBe(true)
  })

  test('PDH and WAGO ends carry strip lengths and wire facts', () => {
    const g = buildGuide(swerveRobot())
    const wires = g.flatMap(s => s.items).filter(i => i.wire)
    const pdh = wires.find(i => i.wire!.from.label.includes('Distribution') && / \d+\+$/.test(i.wire!.from.label))!
    expect(pdh.wire!.from.stripMm).toBeGreaterThan(0)
    expect(pdh.wire!.mm2).toBeGreaterThan(0)
    expect(pdh.wire!.colorName).toBeTruthy()
    expect(terminalFact('pdh', 'ch05_pos').stripMm).toBe(12)
    expect(terminalFact('pdh', 'ch21_pos').stripMm).toBe(8)
    expect(terminalFact('wago', 'p1').stripMm).toBe(11)
    expect(terminalFact('wago_221_612', 'p1').stripMm).toBe(12)
  })

  test('an end without a published length has no number', () => {
    expect(terminalFact('roborio', 'dio0').stripMm).toBeUndefined()
    expect(terminalFact('radio', 'pos').stripMm).toBeUndefined()
    expect(terminalFact('nope', 'x').stripMm).toBeUndefined()
  })

  test('markdown lists steps, ticks and sources', () => {
    const p = referenceRobot()
    const g = buildGuide(p)
    const md = guideMarkdown(p.name, g, new Set([g[0]!.items[0]!.id]))
    expect(md).toContain('- [x]')
    expect(md).toContain('## 1. ')
    expect(md).toContain('## Kaynaklar')
    expect(usedSources(g).every(s => s.url.startsWith('https://'))).toBe(true)
  })
})

test('an end line states a strip length once', async () => {
  const { endLine } = await import('./guide')
  expect(endLine({ label: 'x', terminal: 'T', note: 'üretici uzunluk vermiyor' })).toBe('T — üretici uzunluk vermiyor')
  expect(endLine({ label: 'x', terminal: 'T', stripMm: 12, note: '24-8 AWG' })).toBe('T — 12 mm soy (24-8 AWG)')
})

test('wire items carry the zones of their two parts and the mounting step names the zone', async () => {
  const { addZone } = await import('./project')
  const p0 = referenceRobot()
  expect(buildGuide(p0).flatMap(s => s.items).some(i => i.zones)).toBe(false)
  const pdh = p0.nodes.find(n => n.device === 'pdh')!
  const p = addZone(p0, { name: 'Güç', x: pdh.x - 1, y: pdh.y - 1, w: 16, h: 30 })
  const steps = buildGuide(p)
  const wires = steps.flatMap(s => s.items).filter(i => i.wire)
  const touching = wires.filter(i => i.zones?.includes('Güç'))
  expect(touching.length).toBeGreaterThan(0)
  expect(touching.length).toBeLessThan(wires.length)
  expect(steps[0]!.items.find(i => i.id === `mount:${pdh.id}`)!.text).toContain('Güç')
  expect(guideMarkdown('x', steps)).toContain('[Güç]')
})
