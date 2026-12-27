// The "cut list" tab: every wire with the length to cut, and the splices and ring terminals to have ready. Pure.
import { lengthUnits, toCsv, wireTotals } from './bom'
import type { WireTotals } from './bom'
import { catalog } from './catalog'
import { buildGuide, wireLine } from './guide'
import { translator } from './i18n'
import type { Lang } from './i18n'
import type { PortRef, Project } from './project'
import type { Pt } from './route'
import type { LengthUnit } from './units'

export interface CutRow {
  id: string
  from: string
  fromId: string
  to: string
  toId: string
  /** Undefined for a ready-made cable (Ethernet, USB, sensor lead). */
  awg: number | undefined
  color: string
  mm: number
  /** Ends of this wire that land on a stud or screw terminal. */
  rings: number
}

export interface CutList {
  rows: CutRow[]
  /** Count and length per colour and gauge; ready-made cables are not cut and are left out. */
  groups: WireTotals['groups']
  wagos: { name: string; count: number }[]
  rings: number
  cables: number
}

export function cutList(p: Project, routes: ReadonlyMap<string, Pt[]> = new Map(), lang: Lang = 'tr'): CutList {
  const byId = new Map(p.wires.map(w => [w.id, w]))
  const stud = ([node, port]: PortRef) => !!catalog[p.nodes.find(n => n.id === node)?.device ?? '']?.ports.find(x => x.id === port)?.stud
  const rows = buildGuide(p, lang).flatMap(s => s.items).flatMap((i): CutRow[] => {
    const w = i.wireId ? byId.get(i.wireId) : undefined
    if (!w || !i.wire) return []
    // The guide may list a wire more than once: one row per wire.
    byId.delete(w.id)
    const { cable, from, to } = i.wire
    return [{
      id: w.id,
      from: from.label,
      fromId: from.ref![0],
      to: to.label,
      toId: to.ref![0],
      awg: cable ? undefined : w.awg,
      color: cable ? wireLine(i.wire, lang) : i.wire.colorName,
      mm: wireTotals({ ...p, wires: [w] }, routes, lang).totalMm,
      rings: cable ? 0 : [w.from, w.to].filter(stud).length,
    }]
  })
  const cut = new Set(rows.filter(r => r.awg !== undefined).map(r => r.id))
  const wagos = new Map<string, number>()
  for (const n of p.nodes) {
    const def = catalog[n.device]
    if (def?.role === 'junction') wagos.set(def.name, (wagos.get(def.name) ?? 0) + 1)
  }
  return {
    rows,
    groups: wireTotals({ ...p, wires: p.wires.filter(w => cut.has(w.id)) }, routes, lang).groups,
    wagos: [...wagos].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name, lang)),
    rings: rows.reduce((s, r) => s + r.rings, 0),
    cables: rows.length - cut.size,
  }
}

export function cutListCsv(list: CutList, unit: LengthUnit, lang: Lang = 'tr'): string {
  const L = translator(lang)
  const u = lengthUnits(unit, lang)
  const rings = list.rings > 0
  return toCsv([
    [L('Nereden', 'From'), L('Nereye', 'To'), L('Renk', 'Colour'), 'AWG', L(`Kesim boyu (${u.group})`, `Cut length (${u.group})`), ...(rings ? [L('Halka pabuç', 'Ring terminals')] : [])],
    ...list.rows.map(r => [r.from, r.to, r.color, r.awg ?? '—', u.groupOf(r.mm), ...(rings ? [r.rings] : [])]),
  ], lang)
}
