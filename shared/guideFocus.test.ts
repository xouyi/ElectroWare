import { expect, test } from 'bun:test'
import { mechanismRobot } from './engine/guideSchematics'
import { buildGuide } from './guide'
import { calloutText, currentItem, itemFocus, nextAfterTick } from './guideFocus'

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
