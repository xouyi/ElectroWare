import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { exampleFiles } from '../scripts/build-examples'
import { BUILTINS, relocalize } from './builtins'
import { paintBuses } from './canBus'
import { validate } from './engine/validate'
import { EXAMPLES } from './examples'
import { nodeBox, parseProject } from './project'
import { routeAll } from './routeAll'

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

test.each(EXAMPLES.map(e => [e.file.en, e] as const))('example %s is named as in the menu, has no findings and draws no wire over a part it does not touch', (_, e) => {
  for (const lang of ['tr', 'en'] as const) {
    const p = e.make(lang)
    expect(p.name).toBe(e.name[lang])
    expect(validate(p, lang)).toEqual([])
    // Its CAN H wires already wear their bus's colour: opening it changes nothing, so it still follows the language.
    expect(paintBuses(p)).toBe(p)
    const over = [...routeAll(p)].flatMap(([id, points]) => {
      const w = p.wires.find(x => x.id === id)!
      return p.nodes.filter(n => n.id !== w.from[0] && n.id !== w.to[0]).filter((n) => {
        const b = nodeBox(n), C = 16
        return points.slice(1).some((q, i) => {
          const a = points[i]!
          return Math.max(a.x, q.x) > b.x * C && Math.min(a.x, q.x) < (b.x + b.w) * C && Math.max(a.y, q.y) > b.y * C && Math.min(a.y, q.y) < (b.y + b.h) * C
        })
      }).map(n => `${w.from.join('.')} -> ${w.to.join('.')} over ${n.id}`)
    })
    expect(over).toEqual([])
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
