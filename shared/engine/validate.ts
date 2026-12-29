import { translator } from '../i18n'
import type { Lang, Tr } from '../i18n'
import type { Project } from '../project'
import { buildNets } from './nets'
import type { Nets } from './nets'
import { traceFeeds } from './power'
import type { Feed } from './power'
import { actuatorRules } from './rules/actuators'
import { canRules } from './rules/can'
import { powerRules } from './rules/power'
import { seasonRules } from './rules/season'

export interface Finding {
  severity: 'error' | 'warning'
  /** Game manual rule number ('R615 (2026)': taken over from the 2026 manual), 'iyi-uygulama' for checks the manual does not state, or the preview tag of what FIRST announced for 2027 (rules/can.ts). */
  rule: string
  message: string
  nodeIds: string[]
  wireIds: string[]
}

export interface Ctx { project: Project; nets: Nets; feeds: Feed[]; L: Tr }
export type Rule = (ctx: Ctx) => Finding[]

const rules: Rule[] = [...powerRules, ...actuatorRules, ...canRules, ...seasonRules]

/** Runs every rule; errors come before warnings. An empty canvas has nothing to check. */
export function validate(p: Project, lang: Lang = 'tr'): Finding[] {
  if (!p.nodes.length) return []
  const nets = buildNets(p)
  const ctx: Ctx = { project: p, nets, feeds: traceFeeds(p, nets), L: translator(lang) }
  const rank = (f: Finding) => (f.severity === 'error' ? 0 : 1)
  // The 2027 rule numbers are not published: a rule taken over from the 2026 manual says which manual its number is from.
  const cite = (f: Finding): Finding => (/^R\d+$/.test(f.rule) ? { ...f, rule: `${f.rule} (2026)` } : f)
  return rules.flatMap(r => r(ctx)).map(cite).sort((a, b) => rank(a) - rank(b))
}
