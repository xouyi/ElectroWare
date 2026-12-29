// Writes examples/en/*.json and examples/tr/*.json from the app's examples: `bun scripts/build-examples.ts`.
import { writeFileSync, mkdirSync } from 'node:fs'
import { EXAMPLES } from '../shared/examples'

/** Path under the repository root -> file content. */
export const exampleFiles = (): Record<string, string> => Object.fromEntries((['en', 'tr'] as const).flatMap(lang =>
  EXAMPLES.map(({ make, file }) => [`examples/${lang}/${file[lang]}.json`, `${JSON.stringify(make(lang), null, 2)}\n`])))

if (import.meta.main) {
  for (const [path, text] of Object.entries(exampleFiles())) {
    const url = new URL(`../${path}`, import.meta.url)
    mkdirSync(new URL('.', url), { recursive: true })
    writeFileSync(url, text)
  }
}
