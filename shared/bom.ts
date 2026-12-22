import { catalog } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { vendorOf } from './catalog/vendors'
import { portPosition } from './project'
import type { Project } from './project'
import type { Pt } from './route'
import type { LengthUnit } from './units'
import { wireInfo } from './wireInfo'

export interface Bom {
  parts: { name: string; count: number }[]
  channels: { channel: string; type: 'ato' | 'atm'; amps: number | undefined; load: string; awg: number | undefined }[]
  canDevices: { name: string; canId: number | undefined }[]
}

/** Bill of materials, PD channel table and CAN id list for the print sheet. */
export function buildBom(p: Project): Bom {
  const counts = new Map<string, number>()
  const canDevices: Bom['canDevices'] = []
  for (const n of p.nodes) {
    const def = catalog[n.device]
    if (!def) continue
    counts.set(def.name, (counts.get(def.name) ?? 0) + 1)
    if (def.role !== 'junction' && def.role !== 'terminator' && def.ports.some(x => x.kind === 'can_h' || x.kind === 'can_l')) {
      canDevices.push({ name: def.name, canId: n.canId })
    }
  }
  const awgOf = new Map(p.wires.map(w => [w.id, w.awg]))
  const isPd = (id: string) => catalog[p.nodes.find(n => n.id === id)?.device ?? '']?.role === 'pd'
  const channels = traceFeeds(p, buildNets(p)).filter(f => isPd(f.sourceNodeId)).map((f) => {
    const awgs = f.wireIds.map(id => awgOf.get(id)).filter((a): a is number => a !== undefined)
    return {
      channel: f.slot.id,
      type: f.slot.type,
      amps: f.amps,
      load: f.loadNodeIds.map((id) => {
        const n = p.nodes.find(x => x.id === id)!
        return n.label ?? catalog[n.device]!.name
      }).join(', '),
      awg: awgs.length ? Math.max(...awgs) : undefined,
    }
  })
  return { parts: [...counts].map(([name, count]) => ({ name, count })), channels, canDevices }
}

// Wire lengths come from the drawing: a 16 px grid cell stands for about 8 mm (see shared/catalog/devices/wago.ts).
const MM_PER_PX = 8 / 16
/** Added to every wire for stripping, crimping and slack. */
export const WIRE_ALLOWANCE_MM = 100

export interface WireTotals {
  groups: { color: string; awg: number; count: number; mm: number }[]
  perAwg: { awg: number; mm: number }[]
  totalMm: number
}

const pathMm = (pts: Pt[]) => pts.slice(1).reduce((s, q, i) => s + Math.abs(q.x - pts[i]!.x) + Math.abs(q.y - pts[i]!.y), 0) * MM_PER_PX

/**
 * Estimated wire per colour + gauge from the routed paths (canvas px, as the canvas draws them). A wire without a route
 * yet counts the right-angle distance between its pins. Every wire gets WIRE_ALLOWANCE_MM on top.
 */
export function wireTotals(p: Project, routes: ReadonlyMap<string, Pt[]>): WireTotals {
  const groups = new Map<string, WireTotals['groups'][number]>()
  const perAwg = new Map<number, number>()
  const pin = (r: Project['wires'][number]['from']) => {
    const n = p.nodes.find(x => x.id === r[0])
    const def = n && catalog[n.device]
    return n && def && def.ports.some(x => x.id === r[1]) ? portPosition(n, def, r[1]) : undefined
  }
  for (const w of p.wires) {
    const info = wireInfo(p, w.id, false)
    if (!info) continue
    const a = pin(w.from)!, b = pin(w.to)!
    const route = routes.get(w.id)
    const mm = (route && route.length > 1 ? pathMm(route) : (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) * 16 * MM_PER_PX) + WIRE_ALLOWANCE_MM
    const key = `${info.colorName}\0${w.awg}`
    const g = groups.get(key) ?? { color: info.colorName, awg: w.awg, count: 0, mm: 0 }
    g.count++
    g.mm += mm
    groups.set(key, g)
    perAwg.set(w.awg, (perAwg.get(w.awg) ?? 0) + mm)
  }
  return {
    groups: [...groups.values()].sort((x, y) => x.awg - y.awg || x.color.localeCompare(y.color, 'tr')),
    perAwg: [...perAwg].sort((x, y) => x[0] - y[0]).map(([awg, mm]) => ({ awg, mm })),
    totalMm: [...perAwg.values()].reduce((s, v) => s + v, 0),
  }
}

/** One CSV cell for a `;`-separated sheet: quoted when needed, and text that a spreadsheet would run as a formula is defused. */
export function csvCell(v: string | number): string {
  if (typeof v === 'number') return String(v).replace('.', ',')
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const comma = (n: number) => String(n).replace('.', ',')
/** Group lengths (cm or in, whole) and totals (m or ft, one decimal) in the unit the user picked. */
export function lengthUnits(unit: LengthUnit) {
  return unit === 'metric'
    ? { group: 'cm', total: 'm', groupOf: (mm: number) => Math.round(mm / 10), totalOf: (mm: number) => comma(Math.round(mm / 100) / 10) }
    : { group: 'in', total: 'ft', groupOf: (mm: number) => Math.round(mm / 25.4), totalOf: (mm: number) => comma(Math.round(mm / 30.48) / 10) }
}

export const lengthNote = (unit: LengthUnit) =>
  `Uzunluklar şemadaki yola göre yaklaşıktır; kablo başına +${unit === 'metric' ? `${WIRE_ALLOWANCE_MM / 10} cm` : `${Math.round(WIRE_ALLOWANCE_MM / 25.4)} in`} pay eklenmiştir.`

/**
 * Bill of materials as a CSV file a Turkish Excel opens as is: UTF-8 with BOM, `;` between cells, CRLF line ends.
 * Sections: parts, fuses and breakers, wires per colour + gauge, wire totals per gauge, and a note on the estimate.
 */
export function bomCsv(p: Project, routes: ReadonlyMap<string, Pt[]>, unit: LengthUnit): string {
  const u = lengthUnits(unit)
  const rows: (string | number)[][] = [['ElectroWare malzeme listesi', p.name], []]
  const parts = new Map<string, { name: string; vendor: string; count: number }>()
  const fuses = new Map<string, { type: string; amps: number; count: number }>()
  for (const n of p.nodes) {
    const def = catalog[n.device]
    if (!def) continue
    const part = parts.get(def.id) ?? { name: def.name, vendor: vendorOf(def.id), count: 0 }
    part.count++
    parts.set(def.id, part)
    for (const [slotId, amps] of Object.entries(n.slots ?? {})) {
      const type = def.slots?.find(s => s.id === slotId)?.type === 'ato' ? 'şalter' : 'sigorta'
      const f = fuses.get(`${amps} ${type}`) ?? { type, amps, count: 0 }
      f.count++
      fuses.set(`${amps} ${type}`, f)
    }
  }
  rows.push(['Parçalar'], ['Parça', 'Üretici', 'Adet'], ...[...parts.values()].map(x => [x.name, x.vendor, x.count]), [])
  rows.push(['Sigortalar / şalterler'], ['Değer', 'Adet'])
  rows.push(...[...fuses.values()].sort((a, b) => a.type.localeCompare(b.type, 'tr') || a.amps - b.amps).map(f => [`${comma(f.amps)} A ${f.type}`, f.count]), [])
  const t = wireTotals(p, routes)
  rows.push(['Kablolar'], ['Renk', 'AWG', 'Adet', `Toplam uzunluk (${u.group})`], ...t.groups.map(g => [g.color, g.awg, g.count, u.groupOf(g.mm)]), [])
  rows.push(['Toplam kablo'], ['AWG', `Toplam uzunluk (${u.total})`], ...t.perAwg.map(a => [a.awg, u.totalOf(a.mm)]), ['Toplam', u.totalOf(t.totalMm)], [])
  rows.push([lengthNote(unit)])
  // Totals arrive pre-formatted ("0,7"): written as they are, not through the number path.
  return `\uFEFF${rows.map(r => r.map(c => (typeof c === 'string' && /^\d+(,\d+)?$/.test(c) ? c : csvCell(c))).join(';')).join('\r\n')}\r\n`
}
