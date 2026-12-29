import { describe, expect, test } from 'bun:test'
import { referenceRobot, subsystemRobot, swerveRobot } from './engine/fixtures'
import { competitionRobot, kitbotRobot, mechanismRobot, pneumaticRobot, swervePairRobot } from './engine/guideSchematics'
import { buildGuide } from './guide'
import { calloutText, currentItem, hasFocus, itemFocus, itemOrdinal, moveItem, nextAfterTick } from './guideFocus'

const p = mechanismRobot()
const g = buildGuide(p)
const step = g.find(s => s.wireIds.length && s.items.filter(i => i.wire).length > 2)!

test('current item: picked, else first unticked, else first', () => {
  const [a, b, c] = step.items
  expect(currentItem(step, new Set())!.id).toBe(a!.id)
  expect(currentItem(step, new Set([a!.id]))!.id).toBe(b!.id)
  expect(currentItem(step, new Set([a!.id]), c!.id)!.id).toBe(c!.id)
  expect(currentItem(step, new Set(step.items.map(i => i.id)))!.id).toBe(a!.id)
  expect(currentItem(undefined, new Set())).toBeUndefined()
})

test('ticking advances to the next unticked item, wrapping, and stops when none is left', () => {
  const ids = step.items.map(i => i.id)
  expect(nextAfterTick(step, new Set([ids[0]!]), ids[0]!)).toBe(ids[1])
  expect(nextAfterTick(step, new Set([ids.at(-1)!]), ids.at(-1)!)).toBe(ids[0])
  expect(nextAfterTick(step, new Set(ids), ids[1]!)).toBeUndefined()
})

test('focus of a wire item: its two parts, the wire and numbered ends; of a text item: its parts', () => {
  const it = step.items.find(i => i.wire)!
  const f = itemFocus(it, p)
  expect(f.wireIds).toEqual([it.wireId!])
  expect(f.nodeIds).toHaveLength(2)
  expect(f.ends.map(e => e.n)).toEqual([1, 2])
  const mount = g[0]!.items.find(i => i.nodeIds?.length)!
  expect(itemFocus(mount, p)).toMatchObject({ wireIds: [], nodeIds: mount.nodeIds, ends: [] })
  expect(itemFocus(undefined, p).nodeIds).toEqual([])
})

test('callout text names the action, colour, gauge and strip length', () => {
  const it = g.flatMap(s => s.items).find(i => i.wire && !i.wire.cable && i.wire.from.stripMm !== undefined)!
  const t = calloutText(it)
  expect(t.startsWith('Şimdi burayı yap: ' + it.text)).toBe(true)
  expect(t).toContain(`${it.wire!.awg} AWG`)
  expect(t).toContain(' mm soy')
  expect(calloutText(it, 'inch')).toContain(' in soy')
  expect(calloutText(g[0]!.items[0]!)).toBe(`Şimdi burayı yap: ${g[0]!.items[0]!.text}`)
})

describe('every item points at something on the canvas, or says it has nothing to show', () => {
  const all = [['reference', referenceRobot], ['swerve', swerveRobot], ['subsystem', subsystemRobot], ['kitbot', kitbotRobot], ['swerve pair', swervePairRobot], ['mechanism', mechanismRobot], ['competition', competitionRobot], ['pneumatic', pneumaticRobot]] as const
  test.each(all)('%s', (_, make) => {
    const p = make()
    for (const it of buildGuide(p).flatMap(s => s.items)) {
      const f = itemFocus(it, p)
      expect(hasFocus(it), it.id).toBe(f.nodeIds.length > 0 || f.wireIds.length > 0)
      // Only the general final checks have no target.
      if (!hasFocus(it)) expect(['final:tug', 'final:bare', 'final:polarity', 'final:validate']).toContain(it.id)
    }
    const items = buildGuide(p)[0]!.items
    const dev = (id: string) => p.nodes.find(n => n.id === id)?.device
    expect(items.find(i => i.id === 'mount:battery-off')!.nodeIds!.map(dev)).toEqual(['battery'])
    expect(items.find(i => i.id === 'mount:breaker-off')!.nodeIds!.map(dev)).toEqual(['main_breaker'])
  })
})

describe('next / previous walk item by item across steps', () => {
  const full = g.filter(s => s.items.length)
  const first = full[0]!
  const idx = (s: typeof first) => g.indexOf(s)

  test('next goes to the following item of the same step', () => {
    expect(moveItem(g, idx(first), first.items[0]!.id, 1)).toEqual({ step: idx(first), id: first.items[1]!.id })
  })
  test('next from the last item enters the first item of the next step; previous mirrors it', () => {
    const [a, b] = full
    const last = a!.items.at(-1)!.id
    expect(moveItem(g, idx(a!), last, 1)).toEqual({ step: idx(b!), id: b!.items[0]!.id })
    expect(moveItem(g, idx(b!), b!.items[0]!.id, -1)).toEqual({ step: idx(a!), id: last })
  })
  test('the ends of the guide stop', () => {
    const lastStep = full.at(-1)!
    expect(moveItem(g, idx(lastStep), lastStep.items.at(-1)!.id, 1)).toBeUndefined()
    expect(moveItem(g, idx(first), first.items[0]!.id, -1)).toBeUndefined()
  })
  test('ordinal counts across steps', () => {
    const total = g.reduce((n, s) => n + s.items.length, 0)
    expect(itemOrdinal(g, idx(first), first.items[0]!.id)).toEqual({ n: 1, total })
    const lastStep = full.at(-1)!
    expect(itemOrdinal(g, idx(lastStep), lastStep.items.at(-1)!.id)).toEqual({ n: total, total })
  })
})
