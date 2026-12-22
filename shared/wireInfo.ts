import { catalog } from './catalog'
import type { PortKind } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import type { PortRef, Project } from './project'
import { WIRE_COLORS } from './wire'

export interface WireInfo {
  /** What the wire is, e.g. "Güç +" or "CAN H (sarı)". */
  title: string
  from: string
  to: string
  awg: number
  colorId: string
  colorName: string
  /** True for a cable whose jacket colour is fixed (Ethernet): the stored colour is not shown. */
  fixedColor?: boolean
  /** Protecting channel of a power wire, e.g. "CH00 · 40 A şalter"; absent when unknown. */
  fuse?: string
  /** One line for tooltips. */
  summary: string
}

const TITLES: Partial<Record<PortKind, string>> = {
  power_pos: 'Güç +', power_neg: 'Güç −', can_h: 'CAN H (sarı)', can_l: 'CAN L (yeşil)',
  motor_phase: 'Motor fazı', signal: 'Sinyal', ethernet: 'Ethernet',
}

function resolve(p: Project, r: PortRef) {
  const n = p.nodes.find(x => x.id === r[0])
  const def = n && catalog[n.device]
  const port = def?.ports.find(x => x.id === r[1])
  return n && def && port ? { text: `${n.label ?? def.shortName ?? def.name} ${port.label}`, port } : undefined
}

/** "Part name pin label" for a pin, e.g. "Kraken X60 (Talon FX) V+". */
export const portName = (p: Project, r: PortRef) => resolve(p, r)?.text

/**
 * Name and ends of a wire for the inspector and tooltips; `undefined` when the wire or one of its parts is gone.
 * `withFuse` traces the power channels (not free): leave it off for tooltips on every wire.
 */
export function wireInfo(p: Project, wireId: string, withFuse = true): WireInfo | undefined {
  const w = p.wires.find(x => x.id === wireId)
  const ref = (r: PortRef) => resolve(p, r)
  const a = w && ref(w.from), b = w && ref(w.to)
  if (!w || !a || !b) return undefined
  // A WAGO ('any') end says nothing: take the kind of the first typed pin on its net.
  let kind: PortKind | undefined = [a.port.kind, b.port.kind].find(k => k !== 'any')
  if (!kind) {
    const nets = buildNets(p)
    const peer = nets.ports(nets.of(w.from)).map(ref).find(r => r && r.port.kind !== 'any')
    kind = peer?.port.kind
  }
  const usb = [a.port, b.port].some(x => x.id === 'usb')
  const title = usb ? 'USB' : (kind && TITLES[kind]) || 'Kablo'
  let fuse: string | undefined
  if (withFuse && (kind === 'power_pos' || kind === 'power_neg')) {
    const f = traceFeeds(p, buildNets(p)).find(x => x.wireIds.includes(w.id))
    if (f) fuse = `${f.slot.id.toUpperCase()} · ${f.amps === undefined ? 'sigortasız' : `${f.amps} A ${f.slot.type === 'ato' ? 'şalter' : 'sigorta'}`}`
  }
  // Ethernet cables are drawn in their own jacket colour (see WireEdge), so the stored wire colour does not apply.
  const fixedColor = a.port.kind === 'ethernet' && b.port.kind === 'ethernet'
  const colorId = fixedColor ? 'ethernet' : w.color
  const colorName = fixedColor ? 'Turkuaz' : WIRE_COLORS.find(c => c.id === w.color)?.name ?? w.color
  return {
    title, from: a.text, to: b.text, awg: w.awg, colorId, colorName, fixedColor, fuse,
    summary: `${title}: ${a.text} → ${b.text} · ${w.awg} AWG ${colorName.toLowerCase()}`,
  }
}
