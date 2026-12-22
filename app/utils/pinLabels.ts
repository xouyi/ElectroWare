import type { DeviceDef } from '../../shared/catalog'
import { rotatePoint } from '../../shared/project'
import type { Rotation } from '../../shared/project'
import { pinSizes } from './pins'

export type Side = 'left' | 'right' | 'above' | 'below'
export interface Box { l: number; t: number; r: number; b: number }
export interface LabelInput { x: number; y: number; side: Side; gap: number; text: string }
/** Label centre in box pixels; a vertical label is drawn turned -90deg (reads bottom to top). */
export interface LabelPlace { cx: number; cy: number; vertical: boolean; box: Box }

/** Port labels are text-[7px] font-mono with 1px side padding; monospace advance is about 0.6em. */
export const LABEL_H = 7
export const labelWidth = (text: string) => Math.ceil(text.length * 7 * 0.62) + 2

// Clear space between labels: side by side needs a visible gap or "CANL" "CANH" read as one word; stacked rows less.
const GAP_X = 2
const GAP_Y = 0.5
export const overlaps = (a: Box, b: Box) => a.l < b.r + GAP_X && b.l < a.r + GAP_X && a.t < b.b + GAP_Y && b.t < a.b + GAP_Y

// Along-edge offset (px) a label may move to make room before the row turns or staggers instead.
const SPREAD_MAX = 3
const FLIP: Record<Side, Side> = { left: 'right', right: 'left', above: 'below', below: 'above' }

function boxAt(a: LabelInput, vertical: boolean, d: number, shift = 0): Box {
  const w = labelWidth(a.text)
  const [bw, bh] = vertical ? [LABEL_H, w] : [w, LABEL_H]
  const g = a.gap + d
  const x = a.x + (a.side === 'above' || a.side === 'below' ? shift : 0)
  const y = a.y + (a.side === 'left' || a.side === 'right' ? shift : 0)
  if (a.side === 'left') return { l: x - g - bw, r: x - g, t: y - bh / 2, b: y + bh / 2 }
  if (a.side === 'right') return { l: x + g, r: x + g + bw, t: y - bh / 2, b: y + bh / 2 }
  if (a.side === 'above') return { l: x - bw / 2, r: x + bw / 2, t: y - g - bh, b: y - g }
  return { l: x - bw / 2, r: x + bw / 2, t: y + g, b: y + g + bh }
}

/** Packs touching intervals (centres c, ascending; sizes s) apart, each packed block centred on its members: shifts. */
export function spread(c: number[], s: number[], pad: number): number[] {
  const blocks: { idx: number[]; start: number }[] = []
  const len = (b: { idx: number[] }) => b.idx.reduce((t, j) => t + s[j]! + pad + 0.01, 0)
  for (let i = 0; i < c.length; i++) {
    blocks.push({ idx: [i], start: c[i]! - s[i]! / 2 })
    while (blocks.length > 1 && blocks.at(-2)!.start + len(blocks.at(-2)!) > blocks.at(-1)!.start) {
      const idx = [...blocks.at(-2)!.idx, ...blocks.pop()!.idx]
      let off = 0
      const starts = idx.map((j) => { const st = c[j]! - s[j]! / 2 - off; off += s[j]! + pad + 0.01; return st })
      blocks[blocks.length - 1] = { idx, start: starts.reduce((t, v) => t + v, 0) / idx.length }
    }
  }
  const out: number[] = []
  for (const b of blocks) {
    let at = b.start
    for (const j of b.idx) { out[j] = at + s[j]! / 2 - c[j]!; at += s[j]! + pad + 0.01 }
  }
  return out
}

/**
 * Places one label per pin, upright, with no two overlapping. Labels in one line of pins first make room along the
 * edge; a top/bottom row too tight for that turns to read along the wire; whatever still collides tucks closer to its
 * pin, steps one or two lanes deeper, or crosses to the wire side of its pin. Obstacles (fuse slots) are kept clear.
 */
export function layoutLabels(pins: LabelInput[], bounds?: Box, obstacles: Box[] = []): LabelPlace[] {
  const row = (a: LabelInput) => a.side === 'above' || a.side === 'below'
  const vertical = pins.map(() => false)
  const shift = pins.map(() => 0)
  const lines = new Map<string, number[]>()
  for (const [i, a] of pins.entries()) {
    const key = `${a.side}:${Math.round(row(a) ? a.y : a.x)}`
    lines.set(key, [...(lines.get(key) ?? []), i])
  }
  for (const idx of lines.values()) {
    const along = (i: number) => (row(pins[i]!) ? pins[i]!.x : pins[i]!.y)
    idx.sort((i, j) => along(i) - along(j))
    const fit = (turned: boolean) => {
      const size = idx.map(i => (row(pins[i]!) === turned ? LABEL_H : labelWidth(pins[i]!.text)))
      return spread(idx.map(along), size, row(pins[idx[0]!]!) ? GAP_X : GAP_Y)
    }
    let s = fit(false)
    if (Math.max(...s.map(Math.abs)) > SPREAD_MAX && row(pins[idx[0]!]!)) {
      for (const i of idx) vertical[i] = true
      s = fit(true)
    }
    if (Math.max(...s.map(Math.abs)) <= SPREAD_MAX) idx.forEach((i, k) => { shift[i] = s[k]! })
  }
  const order = pins.map((_, i) => i).sort((i, j) => pins[i]!.x - pins[j]!.x || pins[i]!.y - pins[j]!.y)
  const taken = [...obstacles]
  const out: LabelPlace[] = Array.from({ length: pins.length })
  for (const i of order) {
    const a = pins[i]!
    const side = (b: LabelInput) => b.side === 'left' || b.side === 'right'
    const depth = side(a) ? labelWidth(a.text) + GAP_X : (vertical[i] ? labelWidth(a.text) : LABEL_H) + GAP_Y
    const tries = [0, -0.5, -1, -1.5, ...Array.from({ length: 12 }, (_, k) => (k + 1) * (depth + 0.01))]
    const inward = tries.map(d => boxAt(a, vertical[i]!, d, shift[i]))
    const outward = tries.map(d => boxAt({ ...a, side: FLIP[a.side] }, vertical[i]!, d, shift[i]))
    const clear = (b: Box) => !taken.some(t => overlaps(t, b))
    const inside = (b: Box) => !bounds || (b.l >= bounds.l && b.r <= bounds.r && b.t >= bounds.t && b.b <= bounds.b)
    // Inside the body within two lanes of the pin; else on the wire side next to the pin rather than far away.
    const box = inward.slice(0, 6).find(b => clear(b) && inside(b)) ?? [...outward, ...inward].find(clear) ?? inward[0]!
    const p = { cx: (box.l + box.r) / 2, cy: (box.t + box.b) / 2, vertical: vertical[i]!, box }
    taken.push(box)
    out[i] = p
  }
  return out
}

/** Fuse slot box centre per slot: past its channel's port labels, toward the body (box SLOT_W x SLOT_H px). */
export const SLOT_OFFSET = 36
export const SLOT_W = 22
export const SLOT_H = 12
export function slotCentres(def: DeviceDef, pins: { port: { group?: string }; p: { x: number; y: number }; side: Side }[]) {
  return (def.slots ?? []).flatMap((slot) => {
    const ports = pins.filter(x => x.port.group === slot.group)
    if (!ports.length) return []
    const mx = ports.reduce((a, x) => a + x.p.x, 0) / ports.length
    const my = ports.reduce((a, x) => a + x.p.y, 0) / ports.length
    const side = ports[0]!.side
    const x = side === 'left' ? mx - SLOT_OFFSET : side === 'right' ? mx + SLOT_OFFSET : mx
    const y = side === 'above' ? my - SLOT_OFFSET : side === 'below' ? my + SLOT_OFFSET : my
    return [{ id: slot.id, x, y }]
  })
}

/** Pin position, drawn size, inward label side and label placement for every port of a (rotated) device. */
export function pinLayout(def: DeviceDef, rotation: Rotation, cell: number) {
  const turned = rotation === 90 || rotation === 270
  const center = { x: (turned ? def.height : def.width) * cell / 2, y: (turned ? def.width : def.height) * cell / 2 }
  const sizes = pinSizes(def, cell)
  const rot = (x: number, y: number) => {
    const d = rotatePoint(def, rotation, x, y)
    return { x: d.x * cell, y: d.y * cell }
  }
  const pins = def.ports.map((port) => {
    const p = rot(port.x, port.y)
    let near = Infinity
    let alongY = true
    for (const o of def.ports) {
      // A hover-only neighbour never shows beside this label, so it does not decide which way the label goes.
      if (o === port || (o.quietLabel && !port.quietLabel)) continue
      const q = rot(o.x, o.y)
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (d < near) { near = d; alongY = Math.abs(q.y - p.y) >= Math.abs(q.x - p.x) }
    }
    const size = sizes.get(port.id)!
    // Label goes inward, across the line the neighbours form.
    const side: Side = alongY ? (p.x > center.x ? 'left' : 'right') : (p.y > center.y ? 'above' : 'below')
    return { port, p, size, side }
  })
  const slots = slotCentres(def, pins).map(s => ({ l: s.x - SLOT_W / 2, r: s.x + SLOT_W / 2, t: s.y - SLOT_H / 2, b: s.y + SLOT_H / 2 }))
  const body = { l: 0, t: 0, r: center.x * 2, b: center.y * 2 }
  const input = (x: typeof pins[number]) => ({ x: x.p.x, y: x.p.y, side: x.side, gap: x.size / 2 + 2, text: x.port.shortLabel ?? x.port.label })
  const loud = pins.filter(x => !x.port.quietLabel)
  const labels = layoutLabels(loud.map(input), body, slots)
  // Hover-only labels show one at a time, so each is laid out alone.
  return pins.map(x => ({ ...x, label: x.port.quietLabel ? layoutLabels([input(x)], body, slots)[0]! : labels[loud.indexOf(x)]! }))
}
