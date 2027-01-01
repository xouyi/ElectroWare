// The projects the app ships with. An untouched one follows the interface language; an edited one is the user's.
import { referenceRobot, swerveRobot } from './engine/fixtures'
import { competitionRobot, kitbotRobot, mechanismRobot, multiBusRobot, pneumaticRobot, swervePairRobot, virtualRobot } from './engine/guideSchematics'
import { systemcoreRobot } from './engine/systemcoreFixtures'
import type { Lang } from './i18n'
import { emptyProject } from './project'
import type { Project } from './project'

export const BUILTINS = [emptyProject, referenceRobot, swerveRobot, competitionRobot, multiBusRobot, kitbotRobot, pneumaticRobot, swervePairRobot, mechanismRobot, systemcoreRobot, virtualRobot]

/** JSON with sorted keys, so two structurally equal projects give the same text. */
const canon = (v: unknown) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
  : x))

let shipped: Set<string> | undefined
/** Whether `p` is a built-in as shipped, in either language. */
export function isBuiltin(p: Project): boolean {
  shipped ??= new Set(BUILTINS.flatMap(make => [canon(make('tr')), canon(make('en'))]))
  return shipped.has(canon(p))
}

/** `p` in `lang` when it equals a built-in in the other language, otherwise `p` itself. */
// shortcut: only the current shape of each built-in is recognised; an example saved by a release that laid it out
// differently keeps its language. Store old shapes here if that ever matters.
export function relocalize(p: Project, lang: Lang): Project {
  const text = canon(p)
  const make = BUILTINS.find(f => canon(f(lang === 'en' ? 'tr' : 'en')) === text)
  return make ? make(lang) : p
}
