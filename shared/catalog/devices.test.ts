// Every catalog device, checked from its data alone: adding a file to devices/ puts it under all of these.
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { pinLayout, overlaps } from '../../app/utils/pinLabels'
import { bomCsv } from '../bom'
import { FUSE_OPTIONS } from '../engine/fuses'
import { minAwgFor } from '../engine/rules/power'
import { validate } from '../engine/validate'
import { copyGroup, parseClip, pasteClip } from '../group'
import { buildGuide, guideMarkdown, terminalFact } from '../guide'
import { canConnect, parseProject, partnerPort } from '../project'
import type { Project, Rotation } from '../project'
import { spliceRefusal, spliceWire } from '../splice'
import { wireInfo } from '../wireInfo'
import { PALETTE_GROUPS, catalog, paletteGroup, shortOf } from './index'
import { DUT, deviceRobot, lineOf, linesOf } from './testProject'
import type { DeviceDef } from './types'
import { vendorOf } from './vendors'

const DIR = new URL('.', import.meta.url).pathname
const devices = Object.values(catalog)
const KINDS = ['power_pos', 'power_neg', 'can_h', 'can_l', 'motor_phase', 'signal', 'ethernet', 'any']
// Cells; the closest real pins (roboRIO DIO) are 0.26 apart, and a pin is never drawn smaller than 4 px (0.25 cell).
const MIN_PIN_GAP = 0.25

/** Devices whose ends get no "what to do here" line in the guide, and why. */
const NO_END_FACT: Record<string, string> = {
  neo: 'leads fixed to the motor',
  neo_550: 'leads fixed to the motor',
  cim: 'leads fixed to the motor',
  koors40_can: 'leads fixed to the controller',
  cancoder: 'pigtail leads fixed to the sensor',
  canivore: 'nothing published for its terminals',
  mz80: 'leads fixed to the sensor',
  limit_switch: 'generic switch, no published terminal data',
  ir_break_beam: 'leads fixed to the sensor',
  candle: 'pigtail leads fixed to the controller',
  led_strip: 'generic strip, no published terminal data',
  limelight_4: 'no strip length published',
  radio: 'no strip length published',
  radio_v2: 'no strip length published',
  rsl: 'no strip length published',
  compressor: 'the maker publishes no terminal data for its leads',
  solenoid_single: 'generic valve, no published terminal data',
  solenoid_double: 'generic valve, no published terminal data',
  servo: 'leads fixed to the servo',
  arducam_ov9281: 'ready-made USB cable fixed to the camera',
}

/** Devices whose happy path cannot validate clean, and why. */
const SMOKE_EXCEPTIONS: Record<string, string> = { roborio: 'not legal in 2027; kept so that older projects open' }

test('every device file is registered in the catalog under a unique id', async () => {
  const exported: DeviceDef[] = []
  for (const file of readdirSync(`${DIR}devices`).filter(f => f.endsWith('.ts'))) {
    const mod = await import(`${DIR}devices/${file}`) as Record<string, unknown>
    for (const v of Object.values(mod).flat() as DeviceDef[]) if (v?.ports) exported.push(v)
  }
  const ids = exported.map(d => d.id)
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  expect(ids.filter(id => catalog[id]?.id !== id)).toEqual([])
  expect(ids.length).toBe(devices.length)
})

describe.each(devices.map(d => [d.id, d] as const))('%s', (id, d) => {
  test('footprint and pins', () => {
    expect(d.width).toBeGreaterThanOrEqual(2)
    expect(d.height).toBeGreaterThanOrEqual(2)
    expect(new Set(d.ports.map(p => p.id)).size).toBe(d.ports.length)
    expect(d.ports.filter(p => !(p.x >= 0 && p.x <= d.width && p.y >= 0 && p.y <= d.height)).map(p => `${p.id} is outside the ${d.width}x${d.height} footprint`)).toEqual([])
    const close = d.ports.flatMap((a, i) => d.ports.slice(i + 1).filter(b => Math.hypot(a.x - b.x, a.y - b.y) < MIN_PIN_GAP).map(b => `${a.id} and ${b.id} are too close to click apart`))
    expect(close).toEqual([])
  })

  test('port kinds, pairs and groups', () => {
    expect(d.ports.filter(p => !KINDS.includes(p.kind)).map(p => p.id)).toEqual([])
    const count = (k: string) => d.ports.filter(p => p.kind === k).length
    expect({ can: count('can_h') }).toEqual({ can: count('can_l') })
    const lonely = d.ports.filter(p => (p.kind === 'can_h' || p.kind === 'can_l') && !partnerPort(d, p.id)).map(p => p.id)
    const unpaired = d.ports.filter(p => /(^|_)(pos|neg)(_|$)/.test(p.id) && !/^dio/.test(p.id) && !partnerPort(d, p.id)).map(p => p.id)
    expect([...lonely, ...unpaired]).toEqual([])
    // A channel or output group holds a positive and a negative terminal.
    for (const g of new Set(d.ports.flatMap(p => p.group ?? []))) {
      const kinds = new Set(d.ports.filter(p => p.group === g).map(p => p.kind))
      expect({ group: g, pos: kinds.has('power_pos'), neg: kinds.has('power_neg') }).toEqual({ group: g, pos: true, neg: true })
    }
    for (const g of d.internal ?? []) for (const pid of g) expect(d.ports.some(p => p.id === pid)).toBe(true)
    for (const p of d.ports) expect(canConnect(p, p)).toBe(true)
  })

  test('labels are present, short and never overlap', () => {
    expect(d.ports.filter(p => !p.label.trim()).map(p => p.id)).toEqual([])
    expect(d.ports.map(p => p.shortLabel ?? p.label).filter(t => t.length > 10)).toEqual([])
    for (const l of d.labels ?? []) expect(l.x >= 0 && l.x <= d.width && l.y >= 0 && l.y <= d.height).toBe(true)
    for (const r of [0, 90, 180, 270] as Rotation[]) {
      const boxes = pinLayout(d, r, 16).filter(x => !x.port.quietLabel).map(x => ({ id: x.port.id, box: x.label.box }))
      const clashes = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => overlaps(a.box, b.box)).map(b => `${a.id} over ${b.id} at ${r}`))
      expect(clashes).toEqual([])
    }
  })

  test('image exists and matches the footprint', () => {
    expect(d.image).toBe(`/devices/${id}.webp`)
    const file = `${DIR}../../public${d.image}`
    expect({ file: d.image, exists: existsSync(file) }).toEqual({ file: d.image, exists: true })
    // WebP with alpha (VP8X chunk): canvas width and height minus one, 24 bits each, little endian.
    const webp = readFileSync(file)
    expect(webp.toString('latin1', 12, 16)).toBe('VP8X')
    const ratio = ((webp.readUIntLE(24, 3) + 1) / (webp.readUIntLE(27, 3) + 1)) / (d.width / d.height)
    expect(Math.abs(ratio - 1)).toBeLessThan(0.01)
  })

  test('names, texts, vendor and palette section', () => {
    expect(d.name.trim()).not.toBe('')
    expect((shortOf(d) ?? '').trim()).not.toBe('')
    if (d.abbr) expect(d.abbr).toMatch(/^[A-Z0-9]{2,5}$/)
    if (d.shortName) expect(d.shortName.length).toBeLessThanOrEqual(12)
    for (const text of [d.description, d.hint, d.descriptionEn, d.hintEn]) expect(text && text.length <= 240).toBe(true)
    expect(`${d.descriptionEn} ${d.hintEn} ${d.ports.map(p => p.label).join(' ')} ${Object.values(d.groupLabels ?? {}).join(' ')}`).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
    expect(vendorOf(id)).not.toBe('')
    expect(PALETTE_GROUPS).toContain(paletteGroup(d))
  })

  test('has a guide end fact, or is listed as not needing one', () => {
    const has = d.ports.some(p => Object.keys(terminalFact(id, p.id)).length > 0)
    expect({ id, fact: has }).toEqual({ id, fact: !(id in NO_END_FACT) })
  })

  test('fuse slots fit the fuse rule data', () => {
    const slots = d.slots ?? []
    expect(new Set(slots.map(s => s.id)).size).toBe(slots.length)
    for (const s of slots) {
      const options: readonly number[] = FUSE_OPTIONS[s.type] ?? []
      expect({ slot: s.id, rating: options.some(a => a <= s.maxAmps) }).toEqual({ slot: s.id, rating: true })
      const ports = d.ports.filter(p => p.group === s.group)
      expect(ports.map(p => p.kind).sort()).toEqual(['power_neg', 'power_pos'])
      // The terminal takes a wire thick enough for the biggest protection the slot holds (R622).
      for (const p of ports) if (p.awg) expect(p.awg[0]).toBeLessThanOrEqual(minAwgFor(s.type, s.maxAmps))
    }
  })

  test('a project holding only this device validates without throwing', () => {
    const p = { ...deviceRobot('battery'), nodes: [{ id: DUT, device: id, x: 0, y: 0, rotation: 0 as const }], wires: [] }
    expect(() => validate(p)).not.toThrow()
  })

  // A motor passes when any controller drives it cleanly.
  const robots = () => (d.role === 'motor' ? ['spark_max', 'spark_flex', 'talon_fxs'] : ['spark_max']).map(c => deviceRobot(id, c))
  const errorsOf = (p: Project) => validate(p).filter(f => f.severity === 'error').map(f => `${f.rule}: ${f.message}`)
  const robot = () => robots().reduce((best, p) => (errorsOf(p).length < errorsOf(best).length ? p : best))

  test.skipIf(id in SMOKE_EXCEPTIONS)('passes validation when wired the normal way', () => {
    expect(errorsOf(robot())).toEqual([])
  })

  test('guide, parts list, wire info, splice, copy/paste and save all work with it', () => {
    const p = robot()
    const steps = buildGuide(p)
    const texts = [
      guideMarkdown(p.name, steps).replace(/https?:\S+/g, ''),
      bomCsv(p, linesOf(p)),
      ...p.wires.map(w => JSON.stringify(wireInfo(p, w.id))),
      ...validate(p).map(f => f.message),
    ]
    for (const t of texts) expect(t).not.toMatch(/undefined|NaN|\[object|zzdut|\b\w+_(pos|neg)\b|\bcan_[hl]/)

    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)

    const clip = parseClip(JSON.parse(JSON.stringify(copyGroup(p, p.nodes.map(n => n.id), []))))
    const pasted = pasteClip(p, clip, { x: 200, y: 200 })
    expect(pasted.project.nodes.length).toBe(p.nodes.length * 2)
    expect(() => parseProject(pasted.project)).not.toThrow()

    for (const w of p.wires.filter(w => !spliceRefusal(p, w.id))) {
      const r = spliceWire(p, w.id, lineOf(p, w), lineOf(p, w)[1]!)
      expect({ wire: w.id, spliced: !!r }).toEqual({ wire: w.id, spliced: true })
      expect(() => validate(parseProject(r!.project))).not.toThrow()
    }
  })
})
