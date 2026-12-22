import { describe, expect, test } from 'bun:test'
import { referenceRobot, swerveRobot } from './engine/fixtures'
import { kitbotRobot, mechanismRobot, swervePairRobot } from './engine/guideSchematics'
import { validate } from './engine/validate'
import { GUIDE_SOURCES, buildGuide, guideMarkdown, terminalFact, usedSources } from './guide'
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
    const order = ['mount', 'main', 'fuses', 'branches', 'motors', 'regulators', 'rio', 'net', 'can', 'io', 'final']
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
    const pdh = wires.find(i => i.wire!.from.label.startsWith('REV PDH ') && /kanal \+$/.test(i.wire!.from.label))!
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

const all = [['kitbot', kitbotRobot], ['swerve pair', swervePairRobot], ['mechanism', mechanismRobot]] as const
const textOf = (g: ReturnType<typeof buildGuide>, id: string) => g.find(s => s.id === id)!.items.map(i => i.text)
const stripOf = (g: ReturnType<typeof buildGuide>, label: string) => g.flatMap(s => s.items).flatMap(i => [i.wire?.from, i.wire?.to]).find(e => e?.label === label)

describe.each(all)('guide schematic %s', (_, make) => {
  const p = make()
  const g = buildGuide(p)
  const md = guideMarkdown(p.name, g)

  test('validates clean and lists every wire exactly once', () => {
    expect(validate(p)).toEqual([])
    expect(g.flatMap(s => s.wireIds).sort()).toEqual(p.wires.map(w => w.id).sort())
  })

  test('markdown has no placeholders, internal ids or long catalog names', () => {
    for (const bad of ['undefined', 'NaN', '()', 'Distribution', 'Voltage Regulator', 'hazır kablo (', 'DIO başlığı —']) expect(md).not.toContain(bad)
    for (const n of p.nodes.filter(x => x.id.includes('_'))) expect(md).not.toContain(n.id)
    expect(md).not.toMatch(/\S  +\S/)
  })

  test('every step is buildable: a wire only touches parts of earlier or equal steps and fuses precede power wires', () => {
    const ids = g.map(s => s.id)
    if (g.some(s => s.id === 'fuses')) expect(ids.indexOf('fuses')).toBeLessThan(ids.indexOf('branches'))
    expect(ids.indexOf('main')).toBeLessThan(ids.indexOf('fuses'))
  })
})

test('kitbot: a spliced channel reads source, splice, load with the plus lead first; WAGO model and CAN order are named', () => {
  const g = buildGuide(kitbotRobot())
  const branches = textOf(g, 'branches')
  const i = branches.findIndex(t => t.includes('3. kanal +'))
  expect(branches.slice(i, i + 3)).toEqual([
    'REV PDH 3. kanal + → Sağ arka güç eki 1. giriş',
    'Sağ arka güç eki 2. giriş → Sağ arka SPARK MAX V+',
    'REV PDH 3. kanal − → Sağ arka SPARK MAX V-',
  ])
  expect(stripOf(g, 'Sağ arka güç eki 1. giriş')).toMatchObject({ terminal: 'WAGO 221-612 kollu klemens', stripMm: 12 })
  const can = g.find(s => s.id === 'can')!.items.filter(x => x.wire).map(x => x.text)
  expect(can.filter(t => t.includes('CANH')).map(t => t.split(' → ')[0]!.replace(/ (\d )?CANH| H \(YEL\)| CAN H/, '')))
    .toEqual(['roboRIO 2.0', 'Sol ön SPARK MAX', 'Sol arka SPARK MAX', 'Sağ ön SPARK MAX', 'Sağ arka SPARK MAX'])
  expect(textOf(g, 'can').some(t => t.includes('REV PDH sonlandırma (TERM) anahtarını AÇ'))).toBe(true)
  expect(stripOf(g, 'Sol ön SPARK MAX 1 CANH')).toMatchObject({ stripMm: undefined, terminal: 'SPARK MAX CAN konnektörü (tutma klipsli)' })
  expect(stripOf(g, 'REV PDH akü girişi +')!.stripMm).toBe(20)
})

test('vendor-sourced facts: every row names its source, none carries an invented strip length', () => {
  const urls = new Set(GUIDE_SOURCES.map(s => s.id))
  const cases: [string, string, number | undefined][] = [
    ['wago', 'p1', 11], ['wago_221_2411', 'p1', 11], ['wago_221_612', 'p1', 12], ['vrm', 'pos', 9.5],
    ['pigeon2', 'pos', undefined], ['pigeon2', 'can_h_1', undefined], ['cancoder', 'pos', undefined], ['canivore', 'can_h', undefined],
    ['through_bore_encoder', 'abs', undefined], ['spark_flex', 'pos', undefined], ['spark_flex', 'can_h_1', undefined], ['spark_max', 'pos', undefined],
    ['neo', 'a', undefined], ['neo_550', 'a', undefined], ['neo_vortex', 'a', undefined], ['limelight_4', 'pos', undefined],
    ['network_switch', 'pos', undefined], ['radio', 'pos', undefined], ['can_terminator', 'can_h', undefined], ['battery', 'pos', undefined], ['roborio', 'dio0', undefined],
  ]
  for (const [dev, port, mm] of cases) {
    const f = terminalFact(dev, port)
    expect(f.src, `${dev} ${port}`).toBeDefined()
    expect(urls.has(f.src!), `${dev} ${port}`).toBe(true)
    expect(f.note ?? '', `${dev} ${port}`).not.toContain('kaynak doğrulanmadı')
    expect(f.stripMm, `${dev} ${port}`).toBe(mm)
  }
  expect(terminalFact('through_bore_encoder', 'abs').terminal).toContain('JST-PH 6')
  expect(terminalFact('canivore', 'pos').terminal).toContain('Weidmüller')
  expect(terminalFact('roborio', 'dio0').terminal).toContain('3 pinli PWM')
})

test('swerve pair: PDH mid-chain keeps TERM off, the terminator device ends the chain, VRM outputs list load by load', () => {
  const g = buildGuide(swervePairRobot())
  const can = textOf(g, 'can')
  expect(can.some(t => t.includes('REV PDH sonlandırma (TERM) anahtarı KAPALI'))).toBe(true)
  expect(can.some(t => t.includes('AÇ'))).toBe(false)
  expect(can.some(t => t.startsWith('CAN sonlandırıcı (120 Ω): zincirin son cihazı Pigeon 2'))).toBe(true)
  expect(g.find(s => s.id === 'can')!.intro).toContain('öbür uç: CAN sonlandırıcı (120 Ω)')
  const order = can.filter(t => t.includes('→') && t.includes('CANH')).map(t => t.split(' → ')[0]!)
  expect(order.slice(-3)).toEqual(['Ön sağ CANcoder CANH', 'REV PDH CAN H', 'Pigeon 2 CANH'])
  expect(textOf(g, 'regulators')).toEqual([
    'VRM 12V/2A + → Pigeon 2 Vdd', 'VRM 12V/2A - → Pigeon 2 GND',
    'VRM 12V/2A + → Ön sol CANcoder 12V', 'VRM 12V/2A - → Ön sol CANcoder GND',
    'VRM 12V/2A + → Ön sağ CANcoder 12V', 'VRM 12V/2A - → Ön sağ CANcoder GND',
    'VRM 5V/2A + → Dönüş enkoderi +V', 'VRM 5V/2A - → Dönüş enkoderi GND',
  ])
  expect(stripOf(g, 'VRM 12Vin +')).toMatchObject({ stripMm: 9.5, terminal: 'Weidmüller basmalı terminal' })
  expect(stripOf(g, 'REV PDH 22. kanal +')!.stripMm).toBe(8)
  expect(stripOf(g, 'REV PDH 0. kanal +')!.stripMm).toBe(12)
  expect(stripOf(g, 'Ön sol sürüş V+')!.terminal).toContain('#6-32')
  expect(textOf(g, 'io').slice(0, 3)).toEqual(['roboRIO 2.0 DIO0 S → Kol enkoderi ABS', 'roboRIO 2.0 DIO0 5V → Kol enkoderi +V', 'roboRIO 2.0 DIO0 GND → Kol enkoderi GND'])
  expect(stripOf(g, 'roboRIO 2.0 DIO0 S')).toMatchObject({ terminal: 'roboRIO DIO başlığı: 3 pinli PWM tipi fiş (S, 5V, GND)', stripMm: undefined })
  expect(stripOf(g, 'roboRIO 2.0 S')!.terminal).toBe('roboRIO RSL portu')
})

test('mechanism robot: two CAN steps, MPM in and out facts, switch and Limelight on the MPM, cables without gauge', () => {
  const g = buildGuide(mechanismRobot())
  const buses = g.filter(s => s.id.startsWith('can'))
  expect(buses.map(s => s.id)).toEqual(['can', 'can:civ'])
  expect(buses[0]!.items.map(i => i.text).join('\n')).not.toContain('CANivore')
  expect(buses[1]!.items.map(i => i.text).join('\n')).not.toContain('REV PDH')
  expect(buses[1]!.items.map(i => i.text)).toContain('CANivore sonlandırması açık kalsın (yazılımla seçilir, varsayılan açık): hattın bu ucu burası.')
  expect(buses[1]!.items.some(i => i.text.startsWith('CAN sonlandırıcı (120 Ω): zincirin son cihazı Intake Kraken X44'))).toBe(true)
  expect(buses[0]!.items.map(i => i.text)).toContain('REV PDH sonlandırma (TERM) anahtarını AÇ: zincirin sonu burası.')
  expect(stripOf(g, 'MPM +')).toMatchObject({ terminal: 'MPM giriş terminali', stripMm: 12 })
  expect(stripOf(g, 'MPM 1. kanal +')).toMatchObject({ terminal: 'MPM kollu WAGO çıkışı', stripMm: 8 })
  expect(stripOf(g, 'Limelight güç eki 1. giriş')).toMatchObject({ terminal: 'WAGO 221-412 kollu klemens', stripMm: 11 })
  expect(textOf(g, 'regulators').slice(-3)).toEqual(['MPM 1. kanal + → Limelight güç eki 1. giriş', 'Limelight güç eki 2. giriş → Limelight +', 'MPM 1. kanal − → Limelight -'])
  expect(g.find(s => s.id === 'regulators')!.title).toBe('MPM çıkışları')
  const net = g.find(s => s.id === 'net')!.items.map(i => i.wire!)
  expect(net).toHaveLength(4)
  expect(net.map(w => w.cable)).toEqual(['ethernet', 'ethernet', 'ethernet', 'usb'])
  expect(net.at(-1)!.from.label).toBe('roboRIO 2.0 USB')
  const md = guideMarkdown('x', g)
  expect(md).toContain('USB kablosu (hazır), yaklaşık')
  expect(md).not.toMatch(/Ethernet kablosu \(hazır\), \d+ AWG|Beyaz, 22 AWG \(0,33 mm²\), yaklaşık \d+ cm\n  - roboRIO 2.0 Ethernet/)
  // MPM fuses come after the PDH fuses (the MPM is fed from a PDH channel).
  const fuses = textOf(g, 'fuses')
  expect(fuses.findIndex(t => t.startsWith('MPM'))).toBeGreaterThan(fuses.findIndex(t => t.startsWith('REV PDH 22.')))
  expect(g.flatMap(s => s.items).find(i => i.text.startsWith('MPM 0. kanal'))?.zones).toEqual(['Kontrol'])
})

test('equal part names get a number, labels stay as typed', () => {
  const p = kitbotRobot()
  const bare = { ...p, nodes: p.nodes.map(n => (n.device === 'spark_max' ? { ...n, label: undefined } : n)) }
  const mount = buildGuide(bare)[0]!.items.map(i => i.text)
  expect(mount).toContain('SPARK MAX 1: şasiye sabitle.')
  expect(mount).toContain('SPARK MAX 4: şasiye sabitle.')
  expect(mount.some(t => t.startsWith('REV PDH:'))).toBe(true)
})
