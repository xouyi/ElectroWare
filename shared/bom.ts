import { catalog } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { vendorOf } from './catalog/vendors'
import { portPosition } from './project'
import type { PortRef, Project, Wire } from './project'
import type { Pt } from './route'
import type { LengthUnit } from './units'
import { wireInfo } from './wireInfo'
import { decimal } from './units'
import { translator } from './i18n'
import type { Lang } from './i18n'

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
 * Length of one wire: as measured when the user gave it, else from the routed path (canvas px, as the canvas draws it)
 * plus WIRE_ALLOWANCE_MM. A wire without a route yet counts the right-angle distance between its pins.
 */
export function wireMm(p: Project, w: Wire, routes: ReadonlyMap<string, Pt[]>): number {
  if (w.lengthMm !== undefined) return w.lengthMm
  const route = w.virtual ? undefined : routes.get(w.id)
  if (route && route.length > 1) return pathMm(route) + WIRE_ALLOWANCE_MM
  const pin = (r: PortRef) => {
    const n = p.nodes.find(x => x.id === r[0])!
    return portPosition(n, catalog[n.device]!, r[1])
  }
  const a = pin(w.from), b = pin(w.to)
  return (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) * 16 * MM_PER_PX + WIRE_ALLOWANCE_MM
}

/** Estimated wire per colour + gauge. */
export function wireTotals(p: Project, routes: ReadonlyMap<string, Pt[]>, lang: Lang = 'tr'): WireTotals {
  const groups = new Map<string, WireTotals['groups'][number]>()
  const perAwg = new Map<number, number>()
  for (const w of p.wires) {
    const info = wireInfo(p, w.id, false, lang)
    if (!info) continue
    const mm = wireMm(p, w, routes)
    const key = `${info.colorName}\0${w.awg}`
    const g = groups.get(key) ?? { color: info.colorName, awg: w.awg, count: 0, mm: 0 }
    g.count++
    g.mm += mm
    groups.set(key, g)
    perAwg.set(w.awg, (perAwg.get(w.awg) ?? 0) + mm)
  }
  return {
    groups: [...groups.values()].sort((x, y) => x.awg - y.awg || x.color.localeCompare(y.color, lang)),
    perAwg: [...perAwg].sort((x, y) => x[0] - y[0]).map(([awg, mm]) => ({ awg, mm })),
    totalMm: [...perAwg.values()].reduce((s, v) => s + v, 0),
  }
}

/** One CSV cell: quoted when needed, and text that a spreadsheet would run as a formula is defused. */
export function csvCell(v: string | number, lang: Lang = 'tr'): string {
  if (typeof v === 'number') return decimal(v, lang)
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return (lang === 'en' ? /[,"\r\n]/ : /[;"\r\n]/).test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Rows as a CSV file Excel opens as is: UTF-8 with BOM, CRLF line ends, `;` for Turkish and `,` for English. */
export function toCsv(rows: (string | number)[][], lang: Lang = 'tr'): string {
  // A text that is already a formatted number ("0,7" / "0.7") is written as it is, not through the formula defusing.
  return `\uFEFF${rows.map(r => r.map(c => (typeof c === 'string' && /^\d+([.,]\d+)?$/.test(c) ? c : csvCell(c, lang))).join(lang === 'en' ? ',' : ';')).join('\r\n')}\r\n`
}

/** Group lengths (cm or in, whole) and totals (m or ft, one decimal) in the unit the user picked. */
export function lengthUnits(unit: LengthUnit, lang: Lang = 'tr') {
  return unit === 'metric'
    ? { group: 'cm', total: 'm', groupOf: (mm: number) => Math.round(mm / 10), totalOf: (mm: number) => decimal(Math.round(mm / 100) / 10, lang) }
    : { group: 'in', total: 'ft', groupOf: (mm: number) => Math.round(mm / 25.4), totalOf: (mm: number) => decimal(Math.round(mm / 30.48) / 10, lang) }
}

export function lengthNote(unit: LengthUnit, lang: Lang = 'tr'): string {
  const pad = unit === 'metric' ? `${WIRE_ALLOWANCE_MM / 10} cm` : `${Math.round(WIRE_ALLOWANCE_MM / 25.4)} in`
  return translator(lang)(`Uzunluklar şemadaki yola göre yaklaşıktır; kablo başına +${pad} pay eklenmiştir.`, `Lengths are estimated from the routes on the diagram; +${pad} of slack is added per wire.`)
}

/**
 * Bill of materials as a CSV file Excel opens as is: UTF-8 with BOM, CRLF line ends, and the list separator of the
 * language (`;` for Turkish, `,` for English).
 * Sections: parts, fuses and breakers, wires per colour + gauge, wire totals per gauge, and a note on the estimate.
 */
export function bomCsv(p: Project, routes: ReadonlyMap<string, Pt[]>, unit: LengthUnit, lang: Lang = 'tr'): string {
  const L = translator(lang)
  const u = lengthUnits(unit, lang)
  const rows: (string | number)[][] = [[L('ElectroWare malzeme listesi', 'ElectroWare parts list'), p.name], []]
  const parts = new Map<string, { name: string; vendor: string; count: number }>()
  const fuses = new Map<string, { type: string; amps: number; count: number }>()
  for (const n of p.nodes) {
    const def = catalog[n.device]
    if (!def) continue
    const part = parts.get(def.id) ?? { name: def.name, vendor: vendorOf(def.id), count: 0 }
    part.count++
    parts.set(def.id, part)
    for (const [slotId, amps] of Object.entries(n.slots ?? {})) {
      const type = def.slots?.find(s => s.id === slotId)?.type === 'ato' ? L('şalter', 'breaker') : L('sigorta', 'fuse')
      const f = fuses.get(`${amps} ${type}`) ?? { type, amps, count: 0 }
      f.count++
      fuses.set(`${amps} ${type}`, f)
    }
  }
  rows.push([L('Parçalar', 'Parts')], [L('Parça', 'Part'), L('Üretici', 'Maker'), L('Adet', 'Qty')], ...[...parts.values()].map(x => [x.name, x.vendor, x.count]), [])
  rows.push([L('Sigortalar / şalterler', 'Fuses / breakers')], [L('Değer', 'Rating'), L('Adet', 'Qty')])
  rows.push(...[...fuses.values()].sort((a, b) => a.type.localeCompare(b.type, lang) || a.amps - b.amps).map(f => [`${decimal(f.amps, lang)} A ${f.type}`, f.count]), [])
  const t = wireTotals(p, routes, lang)
  rows.push([L('Kablolar', 'Wires')], [L('Renk', 'Colour'), 'AWG', L('Adet', 'Qty'), L(`Toplam uzunluk (${u.group})`, `Total length (${u.group})`)], ...t.groups.map(g => [g.color, g.awg, g.count, u.groupOf(g.mm)]), [])
  rows.push([L('Toplam kablo', 'Total wire')], ['AWG', L(`Toplam uzunluk (${u.total})`, `Total length (${u.total})`)], ...t.perAwg.map(a => [a.awg, u.totalOf(a.mm)]), [L('Toplam', 'Total'), u.totalOf(t.totalMm)], [])
  rows.push([lengthNote(unit, lang)])
  return toCsv(rows, lang)
}
