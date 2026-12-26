// The "connections" table: every part with what feeds it and where each of its wires goes. Pure.
import { catalog, paletteGroup, shortOf } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { translator } from './i18n'
import type { Lang } from './i18n'
import type { Project } from './project'
import { partNames } from './sheets'
import { tagText } from './virtual'
import { portLabel } from './wireInfo'

export interface RegistryRow {
  id: string
  name: string
  /** Kind of part, e.g. "Kraken X60". */
  type: string
  canId?: number
  /** The channel that feeds the part, e.g. "PDH CH7 · 40 A"; empty when none does. */
  power: string
  /** One line per wire on the part: its own pin, and the pin at the other end. */
  links: { wireId: string; pin: string; to: string }[]
}

/** A row per part, in canvas order; splice connectors are wiring, not parts, and appear only as the far end of a wire. */
export function registry(p: Project, lang: Lang = 'tr'): RegistryRow[] {
  const L = translator(lang)
  const names = partNames(p)
  const feeds = traceFeeds(p, buildNets(p))
  return p.nodes.filter(n => catalog[n.device] && paletteGroup(catalog[n.device]!) !== 'connection').map((n) => {
    const def = catalog[n.device]!
    const feed = feeds.find(f => f.loadNodeIds.includes(n.id))
    const channel = feed && /^ch(\d+)$/.exec(feed.slot.group)
    const power = !feed ? '' : [
      `${names.get(feed.sourceNodeId)} ${channel ? `CH${Number(channel[1])}` : feed.slot.group.replace(/^out_/, '').replace('_', '/').toUpperCase()}`,
      feed.amps === undefined ? L('sigortasız', 'no fuse') : `${feed.amps} A`,
    ].join(' · ')
    const links = p.wires.flatMap((w) => {
      const [mine, other] = w.from[0] === n.id ? [w.from, w.to] : w.to[0] === n.id ? [w.to, w.from] : []
      const port = mine && def.ports.find(x => x.id === mine[1])
      return port && other ? [{ wireId: w.id, pin: portLabel(port.label, lang), to: tagText(p, other, lang).replace(/^→ /, '') }] : []
    }).sort((a, b) => a.pin.localeCompare(b.pin, lang, { numeric: true }))
    return { id: n.id, name: names.get(n.id)!, type: shortOf(def)!, canId: n.canId, power, links }
  })
}
