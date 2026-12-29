import { catalog, shortOf } from './catalog'
import type { PortKind } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import type { PortRef, Project } from './project'
import { wireColorName } from './wire'
import { translator } from './i18n'
import type { Lang } from './i18n'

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

const TITLES: Partial<Record<PortKind, [tr: string, en: string]>> = {
  power_pos: ['Güç +', 'Power +'], power_neg: ['Güç −', 'Power −'], can_h: ['CAN H (sarı)', 'CAN H (yellow)'], can_l: ['CAN L (yeşil)', 'CAN L (green)'],
  motor_phase: ['Motor fazı', 'Motor phase'], signal: ['Sinyal', 'Signal'], ethernet: ['Ethernet', 'Ethernet'],
}

/** A catalog pin label in the given language: only the lead colours in brackets need translating. */
export const portLabel = (label: string, lang: Lang = 'tr') =>
  label.replace(/\((red|black|white)\)/, (_, c: string) => `(${wireColorName(c, lang).toLocaleLowerCase(lang)})`)

function resolve(p: Project, r: PortRef, lang: Lang = 'tr') {
  const n = p.nodes.find(x => x.id === r[0])
  const def = n && catalog[n.device]
  const port = def?.ports.find(x => x.id === r[1])
  return n && def && port ? { text: `${n.label ?? shortOf(def)} ${portLabel(port.label, lang)}`, port } : undefined
}

/** "Part name pin label" for a pin, e.g. "Kraken X60 (Talon FX) V+". */
export const portName = (p: Project, r: PortRef, lang: Lang = 'tr') => resolve(p, r, lang)?.text

/**
 * Name and ends of a wire for the inspector and tooltips; `undefined` when the wire or one of its parts is gone.
 * `withFuse` traces the power channels (not free): leave it off for tooltips on every wire.
 */
export function wireInfo(p: Project, wireId: string, withFuse = true, lang: Lang = 'tr'): WireInfo | undefined {
  const L = translator(lang)
  const w = p.wires.find(x => x.id === wireId)
  const ref = (r: PortRef) => resolve(p, r, lang)
  const a = w && ref(w.from), b = w && ref(w.to)
  if (!w || !a || !b) return undefined
  // A WAGO ('any') end says nothing: take the kind of the first typed pin on its net.
  let kind: PortKind | undefined = [a.port.kind, b.port.kind].find(k => k !== 'any')
  if (!kind) {
    const nets = buildNets(p)
    const peer = nets.ports(nets.of(w.from)).map(ref).find(r => r && r.port.kind !== 'any')
    kind = peer?.port.kind
  }
  const usb = [a.port, b.port].some(x => /^usb\d*$/.test(x.id))
  const named = kind && TITLES[kind]
  const mxp = [a.port, b.port].some(x => x.id === 'mxp')
  const title = usb ? 'USB' : mxp ? 'MXP' : named ? L(...named) : L('Kablo', 'Wire')
  let fuse: string | undefined
  if (withFuse && (kind === 'power_pos' || kind === 'power_neg')) {
    const f = traceFeeds(p, buildNets(p)).find(x => x.wireIds.includes(w.id))
    if (f) fuse = `${f.slot.id.toUpperCase()} · ${f.amps === undefined ? L('sigortasız', 'no fuse') : `${f.amps} A ${f.slot.type === 'ato' ? L('şalter', 'breaker') : L('sigorta', 'fuse')}`}`
  }
  // Ethernet cables are drawn in their own jacket colour (see WireEdge), so the stored wire colour does not apply.
  const fixedColor = a.port.kind === 'ethernet' && b.port.kind === 'ethernet'
  const colorId = fixedColor ? 'ethernet' : w.color
  const colorName = fixedColor ? L('Turkuaz', 'Teal') : wireColorName(w.color, lang)
  return {
    title, from: a.text, to: b.text, awg: w.awg, colorId, colorName, fixedColor, fuse,
    summary: `${title}: ${a.text} → ${b.text} · ${w.awg} AWG ${colorName.toLocaleLowerCase(lang)}`,
  }
}
