// Writes examples/en/*.json and examples/tr/*.json from the fixtures: `bun scripts/build-examples.ts`.
import { writeFileSync, mkdirSync } from 'node:fs'
import { competitionRobot, kitbotRobot, mechanismRobot, swervePairRobot, virtualRobot } from '../shared/engine/guideSchematics'

const EXAMPLES = [
  [kitbotRobot, { en: 'kitbot-tank-drive', tr: 'kitbot-tank-surus' }],
  [swervePairRobot, { en: 'swerve-module-pair-vrm', tr: 'swerve-cift-modul-vrm' }],
  [mechanismRobot, { en: 'mechanism-mpm-sensors', tr: 'mekanizma-mpm-sensorlu' }],
  [competitionRobot, { en: 'systemcore-competition-robot', tr: 'systemcore-yarisma-robotu' }],
  [virtualRobot, { en: 'virtual-wires-robot', tr: 'sanal-kablolu-robot' }],
] as const

/** Path under the repository root -> file content. */
export const exampleFiles = (): Record<string, string> => Object.fromEntries((['en', 'tr'] as const).flatMap(lang =>
  EXAMPLES.map(([make, slug]) => [`examples/${lang}/${slug[lang]}.json`, `${JSON.stringify(make(lang), null, 2)}\n`])))

if (import.meta.main) {
  for (const [path, text] of Object.entries(exampleFiles())) {
    const url = new URL(`../${path}`, import.meta.url)
    mkdirSync(new URL('.', url), { recursive: true })
    writeFileSync(url, text)
  }
}
