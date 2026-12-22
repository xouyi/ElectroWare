// Which guide item is "current" and what the canvas should light up for it. Pure, so it is tested without the UI.
import { formatLength } from './units'
import { translator } from './i18n'
import type { Lang } from './i18n'
import type { LengthUnit } from './units'
import type { GuideEnd, GuideItem, GuideStep } from './guide'
import type { PortRef, Project } from './project'

/** The picked item when it is in the step; else the first unticked item; else the first. */
export function currentItem(step: GuideStep | undefined, done: ReadonlySet<string>, picked?: string): GuideItem | undefined {
  const items = step?.items ?? []
  return items.find(i => i.id === picked) ?? items.find(i => !done.has(i.id)) ?? items[0]
}

/** After `id` is ticked: the next unticked item below it, else the first unticked one, else undefined (nothing picked). */
export function nextAfterTick(step: GuideStep | undefined, done: ReadonlySet<string>, id: string): string | undefined {
  const items = step?.items ?? []
  const at = items.findIndex(i => i.id === id)
  const open = (i: GuideItem) => i.id !== id && !done.has(i.id)
  return [...items.slice(at + 1), ...items.slice(0, Math.max(at, 0))].find(open)?.id
}

/** True when the item has something on the canvas to show (a wire or parts); the general checks have not. */
export const hasFocus = (item: GuideItem | undefined) => !!item && (!!item.wireId || !!item.nodeIds?.length)

/** What lights up for an item: parts, wires and the two numbered pins (1 = start end, 2 = end). */
export function itemFocus(item: GuideItem | undefined, project: Project): { nodeIds: string[]; wireIds: string[]; ends: { ref: PortRef; n: 1 | 2 }[] } {
  if (!item) return { nodeIds: [], wireIds: [], ends: [] }
  const wire = item.wireId ? project.wires.find(w => w.id === item.wireId) : undefined
  const ends = ([item.wire?.from, item.wire?.to] as (GuideEnd | undefined)[])
    .flatMap((e, i) => (e?.ref ? [{ ref: e.ref, n: (i + 1) as 1 | 2 }] : []))
  if (wire) return { nodeIds: [...new Set([wire.from[0], wire.to[0]])], wireIds: [wire.id], ends }
  return { nodeIds: item.nodeIds ?? [], wireIds: [], ends }
}

/** "Şimdi burayı yap: A → B · kırmızı 12 AWG · 12 mm soy" for the tag on the canvas (strip only when a source gives it). */
export function calloutText(item: GuideItem, unit: LengthUnit = 'metric', lang: Lang = 'tr'): string {
  const L = translator(lang)
  const w = item.wire
  const parts = [item.text]
  if (w) {
    parts.push(w.cable ? L('hazır kablo', 'ready-made cable') : `${w.colorName.toLocaleLowerCase(lang)} ${w.awg} AWG`)
    const e = [w.from, w.to].find(x => x.stripMm !== undefined)
    if (e) {
      const len = formatLength(e.stripMm!, unit, e.stripIn, lang)
      parts.push(L(`${len} soy`, `strip ${len}`))
    }
  }
  return L(`Şimdi burayı yap: ${parts.join(' · ')}`, `Do this now: ${parts.join(' · ')}`)
}

/** Item-by-item walk through the whole guide: `dir` 1 = next, -1 = previous. Steps without items are skipped. */
export function moveItem(steps: readonly GuideStep[], stepIndex: number, id: string | undefined, dir: 1 | -1): { step: number; id: string } | undefined {
  const flat = steps.flatMap((s, step) => s.items.map(i => ({ step, id: i.id })))
  const at = flat.findIndex(f => f.step === stepIndex && f.id === id)
  // Nothing current (empty step): "next" enters the first item of the following steps, "previous" the last one before.
  if (at < 0) return dir > 0 ? flat.find(f => f.step > stepIndex) : flat.findLast(f => f.step < stepIndex)
  return flat[at + dir]
}

/** "Madde 3 / 28": the 1-based position of the item across the whole guide. */
export function itemOrdinal(steps: readonly GuideStep[], stepIndex: number, id: string | undefined): { n: number; total: number } {
  const flat = steps.flatMap((s, step) => s.items.map(i => ({ step, id: i.id })))
  const at = flat.findIndex(f => f.step === stepIndex && f.id === id)
  return { n: at + 1, total: flat.length }
}
