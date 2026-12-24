// Virtual wires (net-label style): electrically ordinary wires, drawn as a short stub and a tag at each end instead of
// a path across the canvas. Everything here is pure, so it is tested without the UI.
import { catalog, shortOf } from './catalog'
import { translator } from './i18n'
import type { Lang } from './i18n'
import { portPosition } from './project'
import type { PortRef, Project, Wire } from './project'
import type { Box, Pt } from './route'
import { portLabel } from './wireInfo'

/** Same project back when nothing changes, so no undo step is recorded. Normal wires carry no flag at all. */
export function setVirtual(p: Project, ids: readonly string[], on: boolean): Project {
  const set = new Set(ids)
  let changed = false
  const wires = p.wires.map((w) => {
    if (!set.has(w.id) || !!w.virtual === on) return w
    changed = true
    const { virtual: _drop, ...rest } = w
    return on ? { ...rest, virtual: true } : rest
  })
  return changed ? { ...p, wires } : p
}

/** `next` with the wires `prev` did not have made virtual: what was drawn in virtual mode (a pair too). */
export const virtualizeNew = (prev: Project, next: Project): Project => {
  const old = new Set(prev.wires.map(w => w.id))
  return setVirtual(next, next.wires.filter(w => !old.has(w.id)).map(w => w.id), true)
}

/** Wires with exactly one end on the given parts: what leaves a zone or a selection. */
export function outgoingWires(p: Project, nodeIds: readonly string[]): Wire[] {
  const ids = new Set(nodeIds)
  return p.wires.filter(w => ids.has(w.from[0]) !== ids.has(w.to[0]))
}

/**
 * A virtual wire keeps its hand corners for the day it is drawn again. Once a part moves under one of its ends they no
 * longer fit (nobody sees them to fix them), unless both ends moved alike and the corners travelled with them.
 */
export function dropStaleCorners(prev: Project, next: Project): Project {
  const step = (a: PortRef): string | undefined => {
    const at = (p: Project) => {
      const n = p.nodes.find(x => x.id === a[0]), def = n && catalog[n.device]
      return n && def ? portPosition(n, def, a[1]) : undefined
    }
    const s = at(prev), t = at(next)
    return s && t ? `${t.x - s.x},${t.y - s.y}` : undefined
  }
  let changed = false
  const wires = next.wires.map((w) => {
    const old = w.virtual && w.waypoints.length ? prev.wires.find(x => x.id === w.id) : undefined
    if (!old || String(old.from) !== String(w.from) || String(old.to) !== String(w.to)) return w
    const a = step(w.from), b = step(w.to)
    if ((a === '0,0' && b === '0,0') || (a === b && w.waypoints !== old.waypoints)) return w
    changed = true
    return { ...w, waypoints: [] }
  })
  return changed ? { ...next, wires } : next
}

/** What the tag at one end says about the pin at the other: "→ PDH CH3 +". */
export function tagText(p: Project, to: PortRef, lang: Lang = 'tr'): string {
  const n = p.nodes.find(x => x.id === to[0]), def = n && catalog[n.device]
  const port = def?.ports.find(x => x.id === to[1])
  if (!n || !def || !port) return '→ ?'
  const channel = (def.role === 'pd' || def.role === 'sub_pd') && /^ch(\d+)$/.exec(port.group ?? '')
  const pin = channel ? `CH${Number(channel[1])} ${port.kind === 'power_pos' ? '+' : '−'}` : portLabel(port.label, lang)
  return `→ ${n.label ?? shortOf(def)} ${pin}`
}

const CHIP_MAX = 18

/**
 * Zoomed out the tags cannot be read: each part gets one chip naming where its virtual wires go, or counting them when
 * the names do not fit.
 */
export function chipSummaries(p: Project, lang: Lang = 'tr'): { node: string; text: string; wires: string[] }[] {
  const at = new Map<string, { names: Set<string>; wires: string[] }>()
  for (const w of p.wires) {
    if (!w.virtual) continue
    for (const [a, b] of [[w.from, w.to], [w.to, w.from]] as const) {
      const other = p.nodes.find(n => n.id === b[0]), def = other && catalog[other.device]
      if (!other || !def) continue
      const c = at.get(a[0]) ?? { names: new Set<string>(), wires: [] }
      c.names.add(other.label ?? shortOf(def) ?? def.name)
      c.wires.push(w.id)
      at.set(a[0], c)
    }
  }
  return [...at].map(([node, { names, wires }]) => {
    const all = [...names].join(', ')
    const text = all.length <= CHIP_MAX ? all : names.size === 1 ? `${[...names][0]!.slice(0, CHIP_MAX - 1)}…` : translator(lang)(`${wires.length} kablo`, `${wires.length} wires`)
    return { node, text: `→ ${text}`, wires }
  })
}

// Canvas px. The text is squeezed to TAG_CHAR per character (9 px monospace), so the box always fits it.
export const TAG_CHAR = 5.4
// Below this zoom the 9 px tag text is unreadable: tags give way to the per-part chips.
export const TAG_MIN_ZOOM = 0.65
export const TAG_THICK = 13
const STUB = 24 // 1.5 cells past the body
const GAP = 1
export const tagLength = (text: string) => Math.ceil(text.length * TAG_CHAR) + 8

export interface TagEnd { key: string; node: string; pin: Pt; dir: Pt; box: Box; length: number }
export interface Tag {
  /** Pin, body edge, the jog and the tag's near end. */
  points: [Pt, Pt, Pt, Pt]
  rect: Box
  /** Leaves by the top or bottom edge: the text reads upwards, so tags of neighbouring pins stand side by side. */
  vertical: boolean
}

/**
 * A stub and tag per end. Tags leaving a part by one edge are kept apart along that edge: each as near its pin as the
 * others allow, in pin order, so the stubs never cross.
 */
export function layoutTags(ends: readonly TagEnd[]): Map<string, Tag> {
  const sides = new Map<string, TagEnd[]>()
  for (const e of ends) {
    const k = `${e.node}|${e.dir.x},${e.dir.y}`
    sides.set(k, [...sides.get(k) ?? [], e])
  }
  const out = new Map<string, Tag>()
  const step = TAG_THICK + GAP
  // Tags of facing parts (or of two edges at a corner) that would land on one already placed slide further along.
  const taken: Box[] = []
  const hits = (a: Box) => taken.some(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
  for (const list of sides.values()) {
    const flat = list[0]!.dir.x !== 0
    const along = (e: TagEnd) => (flat ? e.pin.y : e.pin.x)
    list.sort((a, b) => along(a) - along(b))
    // Runs of touching tags, each centred on its pins; a run that reaches the previous one joins it.
    const runs: { at: number; n: number; sum: number }[] = []
    for (const e of list) {
      let run = { at: along(e), n: 1, sum: along(e) }
      for (let prev = runs.at(-1); prev && prev.at + prev.n * step > run.at; prev = runs.at(-1)) {
        runs.pop()
        const n = prev.n + run.n, sum = prev.sum + run.sum - run.n * prev.n * step
        run = { at: sum / n, n, sum }
      }
      runs.push(run)
    }
    let i = 0
    for (const r of runs) {
      for (let k = 0; k < r.n; k++) {
        const e = list[i++]!
        const { x, y } = e.dir
        const edge = flat ? (x > 0 ? e.box.x + e.box.w : e.box.x) : (y > 0 ? e.box.y + e.box.h : e.box.y)
        const sign = flat ? x : y
        const pt = (out: number, a: number): Pt => (flat ? { x: edge + sign * out, y: a } : { x: a, y: edge + sign * out })
        const near = sign > 0 ? edge + STUB : edge - STUB - e.length
        const box = (at: number): Box => (flat ? { x: near, y: at - TAG_THICK / 2, w: e.length, h: TAG_THICK } : { x: at - TAG_THICK / 2, y: near, w: TAG_THICK, h: e.length })
        let pos = r.at + k * step
        // Nearest free place on either side of the wanted one.
        for (let d = 1; hits(box(pos)) && d < 40; d++) pos += (d % 2 ? d : -d) * step
        taken.push(box(pos))
        out.set(e.key, {
          points: [e.pin, pt(STUB / 4, along(e)), pt(STUB * 3 / 4, pos), pt(STUB, pos)],
          rect: box(pos),
          vertical: !flat,
        })
      }
    }
  }
  return out
}
