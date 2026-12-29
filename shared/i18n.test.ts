// English output, checked on everything the builders can be made to say: nothing Turkish may show through.
import { expect, test } from 'bun:test'
import { bomCsv } from './bom'
import { catalog } from './catalog'
import { deviceRobot, linesOf } from './catalog/testProject'
import { referenceRobot, subsystemRobot, swerveRobot } from './engine/fixtures'
import { competitionRobot, kitbotRobot, mechanismRobot, swervePairRobot } from './engine/guideSchematics'
import { validate } from './engine/validate'
import { buildGuide, guideMarkdown, stepLines } from './guide'
import { calloutText } from './guideFocus'
import { addZone, emptyProject, parseProject } from './project'
import type { Project } from './project'
import { spliceRefusal } from './splice'
import { wireInfo } from './wireInfo'

const TURKISH = /[çğışÇĞİÖŞÜ]|ö(?!tt)|\b(ve|bir|kablo|sigorta|yok|olmalı|kanal|adet)\b/

/** User text (names, labels, zones, notes) stays as typed, so the Turkish-named test robots lose it. */
const anonymous = (p: Project): Project => ({
  ...p, name: 'Robot', nodes: p.nodes.map(({ label: _, ...n }) => n),
  zones: p.zones?.map(z => ({ ...z, name: 'Area', description: undefined })), notes: [],
})

const robots = [
  emptyProject('en'), referenceRobot('en'), subsystemRobot('en'), swerveRobot('en'),
  ...[kitbotRobot(), mechanismRobot(), swervePairRobot(), competitionRobot()].map(anonymous),
  ...Object.keys(catalog).filter(id => catalog[id]!.role !== 'motor').map(id => anonymous(deviceRobot(id))),
]

/** Broken copies, to make the rules speak. */
const broken = (p: Project): Project[] => [
  p,
  { ...p, wires: [] },
  { ...p, wires: p.wires.map(w => ({ ...w, awg: 22, color: 'green' })) },
  { ...p, wires: p.wires.slice(0, p.wires.length / 2), nodes: p.nodes.map(n => ({ ...n, slots: undefined, canId: 1, termination: false })) },
  { ...p, nodes: p.nodes.map(n => ({ ...n, termination: true, slots: n.slots && Object.fromEntries(Object.keys(n.slots).map(k => [k, 40])) })) },
  { ...p, wires: p.wires.map((w, i) => ({ ...w, to: p.wires[(i + 1) % p.wires.length]!.to })) },
  ...['battery', 'main_breaker', 'pdh', 'systemcore', 'radio', 'rsl'].map(d => ({ ...p, nodes: p.nodes.filter(n => n.device !== d), wires: p.wires.filter(w => ![w.from, w.to].some(r => p.nodes.find(n => n.id === r[0])?.device === d)) })),
]

test('nothing Turkish in the English guide, findings, parts list or wire info', () => {
  const leaks = new Set<string>()
  const see = (t: string | undefined) => { for (const line of (t ?? '').replace(/https?:\S+/g, '').split('\n')) if (TURKISH.test(line)) leaks.add(line) }
  for (const p of robots) {
    const steps = buildGuide(p, 'en')
    see(guideMarkdown(p.name, steps, new Set(), 'inch', 'en'))
    for (const i of steps.flatMap(s => s.items)) see(calloutText(i, 'metric', 'en'))
    see(bomCsv(p, linesOf(p), 'metric', 'en'))
    for (const w of p.wires) { see(wireInfo(p, w.id, true, 'en')?.summary); see(wireInfo(p, w.id, true, 'en')?.fuse); see(spliceRefusal(p, w.id, 'en')) }
    for (const q of broken(p)) for (const f of validate(q, 'en')) see(f.message)
  }
  expect([...leaks]).toEqual([])
})

test.each(['tr', 'en'] as const)('guide lines stay short in %s', (lang) => {
  for (const p of [swervePairRobot(), kitbotRobot(), mechanismRobot()]) {
    for (const s of buildGuide(p, lang)) {
      const { common, items } = stepLines(s, 'metric', lang)
      for (const l of [...common, ...[...items.values()].flat()]) expect(l.length, l).toBeLessThanOrEqual(90)
      for (const it of s.items) {
        expect(it.text.length, it.text).toBeLessThanOrEqual(90)
        expect(calloutText(it, 'metric', lang).length, calloutText(it, 'metric', lang)).toBeLessThanOrEqual(130)
      }
    }
  }
})

test('the leak detector sees Turkish', () => {
  expect(guideMarkdown('Robot', buildGuide(swerveRobot())).split('\n').some(l => TURKISH.test(l))).toBe(true)
})

test('parse errors come in the asked language', () => {
  expect(() => parseProject(null, 'en')).toThrow('Invalid project file.')
  expect(() => parseProject(null)).toThrow('Geçersiz proje dosyası.')
})

test('unnamed zones are numbered in the asked language', () => {
  const zone = { name: '', x: 0, y: 0, w: 4, h: 4 }
  expect(addZone(emptyProject(), zone, 'en').zones![0]!.name).toBe('Zone 1')
  expect(addZone(emptyProject(), zone).zones![0]!.name).toBe('Alan 1')
})

test('Turkish stays the default', () => {
  const p = swerveRobot()
  expect(validate(p)).toEqual(validate(p, 'tr'))
  expect(buildGuide(p)).toEqual(buildGuide(p, 'tr'))
})

// The app layer has no fixtures to render: check its sources instead, so new Turkish copy cannot skip L(tr, en).
test('no Turkish text outside L() in app sources', async () => {
  const root = new URL('..', import.meta.url).pathname
  const string = String.raw`(?:'(?:\\.|[^'\\])*'|\`(?:\\.|[^\`\\])*\`)`
  const call = new RegExp(String.raw`\bL\(\s*${string}\s*,\s*${string}\s*\)`, 'g')
  const left: string[] = []
  for await (const file of new Bun.Glob('app/**/*.{vue,ts}').scan(root)) {
    // The landing page keeps its copy in one typed { tr, en } table, checked for equal keys by the compiler.
    if (file === 'app/components/landing/content.ts') continue
    const src = (await Bun.file(root + file).text())
      .replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
      .replace(call, '')
    for (const line of src.split('\n')) {
      // Allowed: preset names that carry `en`, the slug transliteration, the language's own name.
      if (/[çğıöşüÇĞİÖŞÜ]/.test(line) && !/\ben: '|toLocaleLowerCase\('tr'\)|>Türkçe</.test(line)) left.push(`${file}: ${line.trim()}`)
    }
  }
  expect(left).toEqual([])
})
