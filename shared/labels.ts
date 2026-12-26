// Wire-end labels to print, cut out and wrap around each end of a wire. Pure: the app only lays out what comes out of here.
import { catalog } from './catalog'
import { buildGuide, wireLine } from './guide'
import type { Lang } from './i18n'
import type { PortRef, Project } from './project'
import { protectionOf } from './sheets'

export interface WireLabel {
  /** Wire id plus the end, unique in the list. */
  id: string
  /** The pin this end goes on, e.g. "PDH 7+". */
  here: string
  /** The pin at the other end of the wire. */
  there: string
  /** Gauge or cable type, protecting channel, and the CAN ID of the part this end is on (else of the part at the other end). */
  note: string
}

/** Two labels per wire, one for each end, in build-guide order. */
export function wireLabels(p: Project, lang: Lang = 'tr'): WireLabel[] {
  return buildGuide(p, lang).flatMap(s => s.items).flatMap((i) => {
    const w = i.wireId ? p.wires.find(x => x.id === i.wireId) : undefined
    if (!w || !i.wire) return []
    const { cable, from, to } = i.wire
    const base = [cable ? wireLine(i.wire, lang) : `${w.awg} AWG`, protectionOf(p, w.id, lang)]
    // The power distribution board's own CAN ID would be on every channel wire: there the other end's ID says more.
    const idOf = (ref?: PortRef) => { const n = p.nodes.find(x => x.id === ref?.[0]); return n && catalog[n.device]?.role !== 'pd' ? n.canId : undefined }
    return ([[from, to], [to, from]] as const).map(([a, b], k): WireLabel => {
      const canId = idOf(a.ref) ?? idOf(b.ref)
      return { id: `${w.id}:${k}`, here: a.label, there: b.label, note: [...base, canId !== undefined && `CAN ID ${canId}`].filter(Boolean).join(' · ') }
    })
  })
}
