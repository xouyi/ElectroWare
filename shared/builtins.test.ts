import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { exampleFiles } from '../scripts/build-examples'
import { BUILTINS, relocalize } from './builtins'
import { parseProject } from './project'

const TURKISH = /[çğışöüÇĞİÖŞÜ]|\b(ve|bir|ile|sol|arka|yeni|proje|alan|kablo|ana|eki|kol|motoru|jiroskop|kontrol|sigorta|enkoder)\b/i

/** Every string anywhere in the value. */
const strings = (v: unknown): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []
/** As the app stores and reads it back. */
const stored = (p: unknown) => parseProject(JSON.parse(JSON.stringify(p)))

test.each(BUILTINS.map(f => [f.name, f] as const))('%s has no Turkish in English', (_, make) => {
  expect(strings(make('en')).filter(s => TURKISH.test(s))).toEqual([])
})

test.each(BUILTINS.map(f => [f.name, f] as const))('%s, untouched, follows the language', (_, make) => {
  expect(relocalize(stored(make('tr')), 'en')).toEqual(make('en'))
  expect(relocalize(stored(make('en')), 'tr')).toEqual(make('tr'))
  const same = stored(make('en'))
  expect(relocalize(same, 'en')).toBe(same)
})

test('an edited example is never touched', () => {
  for (const make of BUILTINS) {
    const p = stored(make('tr'))
    const edits = [{ ...p, name: 'Bizim robot' }, { ...p, nodes: [...p.nodes, { id: 'x', device: 'rsl', x: 0, y: 0, rotation: 0 as const }] }]
    if (p.nodes[0]) edits.push({ ...p, nodes: p.nodes.map((n, i) => (i ? n : { ...n, x: n.x + 1 })) })
    for (const q of edits) expect(relocalize(q, 'en')).toBe(q)
  }
})

test('the committed example files are what the generator writes, and they open', () => {
  const files = exampleFiles()
  for (const [path, text] of Object.entries(files)) {
    expect(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), `run: bun scripts/build-examples.ts (${path})`).toBe(text)
    expect(() => parseProject(JSON.parse(text))).not.toThrow()
    if (path.startsWith('examples/en/')) expect(strings(JSON.parse(text)).filter(s => TURKISH.test(s))).toEqual([])
  }
  const onDisk = ['en', 'tr'].flatMap(l => readdirSync(new URL(`../examples/${l}`, import.meta.url)).map(f => `examples/${l}/${f}`))
  expect(onDisk.sort()).toEqual(Object.keys(files).sort())
})
