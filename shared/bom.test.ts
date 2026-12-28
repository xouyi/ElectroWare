import { expect, test } from 'bun:test'
import { WIRE_ALLOWANCE_MM, bomCsv, buildBom, csvCell, wireTotals } from './bom'
import { referenceRobot } from './engine/fixtures'
import { emptyProject } from './project'
import type { Project } from './project'

test('reference robot bill of materials', () => {
  const b = buildBom(referenceRobot())
  expect(b.parts).toContainEqual({ name: 'Kraken X60 (Talon FX)', count: 1 })
  expect(b.parts).toContainEqual({ name: 'WAGO 221-413 Splicing Connector', count: 2 })
  expect(b.channels).toHaveLength(4)
  const ch00 = b.channels.find(c => c.channel === 'ch00')!
  expect(ch00.amps).toBe(40)
  expect(ch00.awg).toBe(12)
  expect(ch00.load).toBe('Kraken X60 (Talon FX)')
  const names = b.canDevices.map(d => d.name)
  expect(names).toContain('Kraken X60 (Talon FX)')
  expect(names).toContain('SPARK MAX')
  expect(names).not.toContain('WAGO 221-413 Splicing Connector')
  expect(b.canDevices.find(d => d.name === 'Kraken X60 (Talon FX)')!.canId).toBe(10)
})

test('empty project gives three empty lists', () => {
  expect(buildBom(emptyProject())).toEqual({ parts: [], channels: [], canDevices: [] })
})

const tiny = (): Project => ({
  ...emptyProject(),
  name: 'Robot; "A"',
  nodes: [
    { id: 'pdh', device: 'pdh', x: 0, y: 0, rotation: 0, slots: { ch00: 40, ch01: 40, ch20: 10 } },
    { id: 'k1', device: 'kraken_x60', x: 40, y: 0, rotation: 0 },
    { id: 'k2', device: 'kraken_x60', x: 60, y: 0, rotation: 0 },
  ],
  wires: [
    { id: 'w1', from: ['k1', 'can_h_1'], to: ['k2', 'can_h_1'], awg: 22, color: 'yellow', waypoints: [] },
    { id: 'w2', from: ['k1', 'can_l_1'], to: ['k2', 'can_l_1'], awg: 22, color: 'green', waypoints: [] },
    { id: 'w3', from: ['k1', 'can_h_2'], to: ['k2', 'can_h_2'], awg: 22, color: 'yellow', waypoints: [] },
  ],
})
// 200 px and 400 px of routed path: 100 mm and 200 mm at 8 mm per 16 px cell.
const routes = new Map([
  ['w1', [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]],
  ['w2', [{ x: 0, y: 0 }, { x: 0, y: 400 }]],
  ['w3', [{ x: 0, y: 0 }, { x: 0, y: 200 }]],
])

test('wire totals group by colour and gauge, with the per-wire allowance', () => {
  const t = wireTotals(tiny(), routes)
  expect(t.groups).toEqual([
    { color: 'Sarı', awg: 22, count: 2, mm: 100 + 100 + 2 * WIRE_ALLOWANCE_MM },
    { color: 'Yeşil', awg: 22, count: 1, mm: 200 + WIRE_ALLOWANCE_MM },
  ])
  expect(t.perAwg).toEqual([{ awg: 22, mm: 400 + 3 * WIRE_ALLOWANCE_MM }])
  expect(t.totalMm).toBe(400 + 3 * WIRE_ALLOWANCE_MM)
})

test('a wire without a route falls back to the straight-line distance between its pins', () => {
  const t = wireTotals(tiny(), new Map())
  expect(t.groups.every(g => g.mm > g.count * WIRE_ALLOWANCE_MM)).toBe(true)
})

test('csv cells: separators, quotes, newlines and formula starts are neutralised', () => {
  expect(csvCell('plain')).toBe('plain')
  expect(csvCell('a;b')).toBe('"a;b"')
  expect(csvCell('say "hi"')).toBe('"say ""hi"""')
  expect(csvCell('two\nlines')).toBe('"two\nlines"')
  expect(csvCell('=SUM(A1)')).toBe('\'=SUM(A1)')
  expect(csvCell('+1')).toBe('\'+1')
  expect(csvCell('-1')).toBe('\'-1')
  expect(csvCell('@x;y')).toBe('"\'@x;y"')
  expect(csvCell(12)).toBe('12')
})

test('metric csv: BOM, CRLF, sections and totals', () => {
  const csv = bomCsv(tiny(), routes, 'metric')
  expect(csv.startsWith('\uFEFF')).toBe(true)
  const rows = csv.slice(1).split('\r\n')
  expect(rows[0]).toBe('ElectroWare malzeme listesi;"Robot; ""A"""')
  expect(rows).toContain('Parça;Üretici;Adet')
  expect(rows).toContain('Kraken X60 (Talon FX);WestCoast Products / CTR Electronics;2')
  expect(rows).toContain('40 A şalter;2')
  expect(rows).toContain('10 A sigorta;1')
  expect(rows).toContain('Renk;AWG;Adet;Toplam uzunluk (cm)')
  expect(rows).toContain('Sarı;22;2;40')
  expect(rows).toContain('Yeşil;22;1;30')
  expect(rows).toContain('AWG;Toplam uzunluk (m)')
  expect(rows).toContain('22;0,7')
  expect(rows).toContain('Toplam;0,7')
  expect(rows).toContain('"Uzunluklar şemadaki yola göre yaklaşıktır; kablo başına +10 cm pay eklenmiştir."')
  expect(csv.includes('\n') && !/[^\r]\n/.test(csv)).toBe(true)
})

test('inch csv shows inches per group and feet in the totals', () => {
  const rows = bomCsv(tiny(), routes, 'inch').split('\r\n')
  expect(rows).toContain('Renk;AWG;Adet;Toplam uzunluk (in)')
  expect(rows).toContain('Sarı;22;2;16')
  expect(rows).toContain('AWG;Toplam uzunluk (ft)')
  expect(rows).toContain('Toplam;2,3')
})

test('a measured wire counts as measured: no route, no allowance', () => {
  const p = tiny()
  const t = wireTotals({ ...p, wires: p.wires.map(w => ({ ...w, lengthMm: 750 })) }, routes)
  expect(t.totalMm).toBe(750 * p.wires.length)
})
