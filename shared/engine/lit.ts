import type { Project } from '../project'
import { buildNets } from './nets'
import { traceFeeds } from './power'
import { ledDriven } from './rules/power'

/** LED strips that would really light: on a live 5 V output, ground returned, data driven. */
export function litStrips(p: Project): Set<string> {
  const strips = p.nodes.filter(n => n.device === 'led_strip')
  if (!strips.length) return new Set()
  const nets = buildNets(p)
  const feeds = traceFeeds(p, nets).filter(f => f.slot.group.includes('5v'))
  return new Set(strips.filter(n =>
    feeds.some(f => f.loadNodeIds.includes(n.id))
    && nets.ports(nets.of([n.id, 'neg'])).length > 1
    && ledDriven(p, nets, n.id)).map(n => n.id))
}
