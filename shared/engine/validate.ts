import type { Project } from '../project'
import { buildNets } from './nets'
import type { Nets } from './nets'
import { traceFeeds } from './power'
import type { Feed } from './power'
import { canRules } from './rules/can'
import { powerRules } from './rules/power'

export interface Finding {
  severity: 'error' | 'warning'
  /** Game manual rule number (e.g. 'R615') or 'iyi-uygulama' for checks the manual does not state. */
  rule: string
  message: string
  nodeIds: string[]
  wireIds: string[]
}

export interface Ctx { project: Project; nets: Nets; feeds: Feed[] }
export type Rule = (ctx: Ctx) => Finding[]

const rules: Rule[] = [...powerRules, ...canRules]

/** Runs every rule; errors come before warnings. An empty canvas has nothing to check. */
export function validate(p: Project): Finding[] {
  if (!p.nodes.length) return []
  const nets = buildNets(p)
  const ctx: Ctx = { project: p, nets, feeds: traceFeeds(p, nets) }
  const rank = (f: Finding) => (f.severity === 'error' ? 0 : 1)
  return rules.flatMap(r => r(ctx)).sort((a, b) => rank(a) - rank(b))
}
