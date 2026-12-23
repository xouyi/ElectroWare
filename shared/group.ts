// Working on several parts (and notes) at once: move, delete, copy/paste, align and distribute. Positions are in cells.
import { freeBox, mapZone, newNodeId, nodeBox, nodesInZone, notesInZone, parseProject } from './project'
import type { Note, Project, ProjectNode, Wire } from './project'

/** What Ctrl+C puts on the clipboard: parts, the wires between them, and notes. */
export interface Clip {
  kind: 'electroware-selection'
  version: 1
  nodes: ProjectNode[]
  wires: Wire[]
  notes: Note[]
}

const CLIP_MAX = 500
type Delta = Map<string, [number, number]>

/** Wires whose two ends are both on the given parts. */
export const internalWires = (p: Project, ids: ReadonlySet<string>) => p.wires.filter(w => ids.has(w.from[0]) && ids.has(w.to[0]))

/**
 * Moves each part and note by its own delta (one new project, so one undo step). A wire whose two ends moved by the same
 * delta keeps its shape (its corners move too); other wires keep their corners, as when one part is dragged.
 * Same project back when nothing moves.
 */
function shift(p: Project, nodes: Delta, notes: Delta): Project {
  const moves = (d: Delta) => [...d.values()].some(([x, y]) => x || y)
  if (!moves(nodes) && !moves(notes)) return p
  const by = <T extends { id: string; x: number; y: number }>(d: Delta) => (o: T): T => {
    const m = d.get(o.id)
    return m && (m[0] || m[1]) ? { ...o, x: o.x + m[0], y: o.y + m[1] } : o
  }
  const wires = p.wires.map((w) => {
    const a = nodes.get(w.from[0]), b = nodes.get(w.to[0])
    return a && b && a[0] === b[0] && a[1] === b[1] && (a[0] || a[1]) && w.waypoints.length
      ? { ...w, waypoints: w.waypoints.map(([x, y]) => [x + a[0], y + a[1]] as [number, number]) }
      : w
  })
  return {
    ...p,
    nodes: p.nodes.map(by(nodes)),
    ...(p.notes && { notes: p.notes.map(by(notes)) }),
    // The same list when no corner moved: the router then keeps the rest of the drawing as it is.
    wires: wires.every((w, i) => w === p.wires[i]) ? p.wires : wires,
  }
}

const uniform = (ids: string[], dx: number, dy: number): Delta => new Map(ids.map(id => [id, [dx, dy]]))

export const moveGroup = (p: Project, nodeIds: string[], noteIds: string[], dx: number, dy: number) =>
  shift(p, uniform(nodeIds, dx, dy), uniform(noteIds, dx, dy))

/** Moves a zone with the parts and notes inside it: the same move as dragging them as a selection. */
export function moveZone(p: Project, id: string, dx: number, dy: number): Project {
  const zoned = dx || dy ? mapZone(p, id, z => ({ ...z, x: z.x + dx, y: z.y + dy })) : p
  return zoned === p ? p : { ...moveGroup(p, nodesInZone(p, id), notesInZone(p, id), dx, dy), zones: zoned.zones }
}

export function removeGroup(p: Project, nodeIds: string[], noteIds: string[]): Project {
  const ids = new Set(nodeIds), notes = new Set(noteIds)
  return {
    ...p,
    nodes: p.nodes.filter(n => !ids.has(n.id)),
    wires: p.wires.filter(w => !ids.has(w.from[0]) && !ids.has(w.to[0])),
    ...(p.notes && { notes: p.notes.filter(n => !notes.has(n.id)) }),
  }
}

export function copyGroup(p: Project, nodeIds: string[], noteIds: string[]): Clip {
  const ids = new Set(nodeIds), notes = new Set(noteIds)
  return {
    kind: 'electroware-selection',
    version: 1,
    nodes: p.nodes.filter(n => ids.has(n.id)),
    wires: internalWires(p, ids),
    notes: (p.notes ?? []).filter(n => notes.has(n.id)),
  }
}

/** Validates untrusted clipboard JSON with the project import rules; throws on anything else. */
export function parseClip(input: unknown): Clip {
  const c = input as Partial<Clip> | null
  if (typeof c !== 'object' || c === null || c.kind !== 'electroware-selection' || c.version !== 1
    || !Array.isArray(c.nodes) || !Array.isArray(c.wires) || !Array.isArray(c.notes)
    || (!c.nodes.length && !c.notes.length) || c.nodes.length > CLIP_MAX || c.wires.length > CLIP_MAX * 4) throw new Error('Geçersiz pano içeriği.')
  const p = parseProject({ version: 1, name: '', ruleset: '2026', nodes: c.nodes, wires: c.wires, notes: c.notes })
  return { kind: 'electroware-selection', version: 1, nodes: p.nodes, wires: p.wires, notes: p.notes ?? [] }
}

/** Bounding box (cells) of the clip's parts and notes. */
export function clipBounds(c: Clip) {
  const r = [...c.nodes.map(nodeBox), ...c.notes]
  const x = Math.min(...r.map(b => b.x)), y = Math.min(...r.map(b => b.y))
  return { x, y, w: Math.max(...r.map(b => b.x + b.w)) - x, h: Math.max(...r.map(b => b.y + b.h)) - y }
}

/** The rectangle (cells) of a zone drawn around the parts and notes, `pad` cells clear of them; undefined for an empty selection. */
export function zoneAround(p: Project, nodeIds: string[], noteIds: string[], pad = 2): { x: number; y: number; w: number; h: number } | undefined {
  const c = copyGroup(p, nodeIds, noteIds)
  if (!c.nodes.length && !c.notes.length) return undefined
  const b = clipBounds(c)
  return { x: Math.floor(b.x) - pad, y: Math.floor(b.y) - pad, w: Math.ceil(b.w) + 2 * pad, h: Math.ceil(b.h) + 2 * pad }
}

/**
 * Adds a copy of the clip with its top-left corner at the free spot nearest to `at` (cells). Copies get fresh ids and
 * no CAN id (two devices must not share one; the rule check then asks for it); a label ending in a number takes the next
 * free number ("Kraken 1" -> "Kraken 2"). Wires keep gauge, colour and shape.
 */
export function pasteClip(p: Project, c: Clip, at: { x: number; y: number }): { project: Project; nodeIds: string[]; noteIds: string[] } {
  const b = clipBounds(c)
  const spot = freeBox(p, Math.ceil(b.w), Math.ceil(b.h), Math.round(at.x), Math.round(at.y))
  const dx = spot.x - b.x, dy = spot.y - b.y
  let next: Project = { ...p, nodes: [...p.nodes] }
  const ids = new Map<string, string>()
  for (const n of c.nodes) {
    const id = newNodeId(next)
    ids.set(n.id, id)
    const { canId: _drop, ...rest } = n
    const label = n.label === undefined ? undefined : nextLabel(next, n.label)
    next.nodes.push({ ...rest, id, x: n.x + dx, y: n.y + dy, ...(label !== undefined && { label }) })
  }
  const wires = [...next.wires]
  let k = 1
  for (const w of c.wires) {
    while (wires.some(x => x.id === `w${k}`)) k++
    wires.push({ ...w, id: `w${k}`, from: [ids.get(w.from[0])!, w.from[1]], to: [ids.get(w.to[0])!, w.to[1]], waypoints: w.waypoints.map(([x, y]) => [x + dx, y + dy]) })
  }
  const notes = [...(next.notes ?? [])]
  const noteIds: string[] = []
  let m = 1
  for (const n of c.notes.slice(0, Math.max(0, 100 - notes.length))) {
    while (notes.some(x => x.id === `n${m}`)) m++
    notes.push({ ...n, id: `n${m}`, x: n.x + dx, y: n.y + dy })
    noteIds.push(`n${m}`)
  }
  next = { ...next, wires, ...((notes.length || next.notes) && { notes }) }
  return { project: next, nodeIds: [...ids.values()], noteIds }
}

/** "Kraken 1" -> the next number after the highest "Kraken <n>" in the project; other labels stay. */
function nextLabel(p: Project, label: string): string {
  const m = /^(.*?)(\d+)$/.exec(label)
  if (!m) return label
  const prefix = m[1]!
  const used = p.nodes.flatMap(n => (n.label?.startsWith(prefix) && /^\d+$/.test(n.label.slice(prefix.length)) ? [Number(n.label.slice(prefix.length))] : []))
  return `${prefix}${Math.max(Number(m[2]), ...used) + 1}`
}

type Item = { kind: 'node' | 'note'; id: string; x: number; y: number; w: number; h: number }
function items(p: Project, nodeIds: string[], noteIds: string[]): Item[] {
  const a = new Set(nodeIds), b = new Set(noteIds)
  return [
    ...p.nodes.filter(n => a.has(n.id)).map(n => ({ kind: 'node' as const, id: n.id, ...nodeBox(n) })),
    ...(p.notes ?? []).filter(n => b.has(n.id)).map(n => ({ kind: 'note' as const, id: n.id, x: n.x, y: n.y, w: n.w, h: n.h })),
  ]
}
/**
 * What align and distribute move as one block: parts wired to each other inside the selection stay together (four
 * copied swerve modules line up as modules), unless the whole selection is one such block (then every item counts).
 */
function blocks(p: Project, list: Item[]) {
  const root = new Map(list.map(i => [i.id, i.id]))
  const find = (id: string): string => (root.get(id) === id ? id : find(root.get(id)!))
  for (const w of internalWires(p, new Set(list.filter(i => i.kind === 'node').map(i => i.id)))) root.set(find(w.from[0]), find(w.to[0]))
  const groups = new Map<string, Item[]>()
  for (const i of list) groups.set(find(i.id), [...groups.get(find(i.id)) ?? [], i])
  const parts = groups.size > 1 ? [...groups.values()] : list.map(i => [i])
  return parts.map((members) => {
    const x = Math.min(...members.map(i => i.x)), y = Math.min(...members.map(i => i.y))
    return { members, x, y, w: Math.max(...members.map(i => i.x + i.w)) - x, h: Math.max(...members.map(i => i.y + i.h)) - y }
  })
}
type Block = ReturnType<typeof blocks>[number]

/** Moves every block to its new top-left corner (rounded to whole cells) as one rigid piece. */
function apply(p: Project, list: Block[], to: (b: Block) => { x: number; y: number }): Project {
  const nodes: Delta = new Map(), notes: Delta = new Map()
  for (const b of list) {
    const t = to(b)
    const d: [number, number] = [Math.round(t.x) - b.x, Math.round(t.y) - b.y]
    for (const it of b.members) (it.kind === 'node' ? nodes : notes).set(it.id, d)
  }
  return shift(p, nodes, notes)
}

export type Align = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

/** Lines the selected parts and notes up on an edge or centre of their common bounds, snapped to whole cells. */
export function alignGroup(p: Project, nodeIds: string[], noteIds: string[], mode: Align): Project {
  const list = blocks(p, items(p, nodeIds, noteIds))
  if (list.length < 2) return p
  const x0 = Math.min(...list.map(i => i.x)), x1 = Math.max(...list.map(i => i.x + i.w))
  const y0 = Math.min(...list.map(i => i.y)), y1 = Math.max(...list.map(i => i.y + i.h))
  return apply(p, list, it => ({
    x: mode === 'left' ? x0 : mode === 'right' ? x1 - it.w : mode === 'hcenter' ? (x0 + x1) / 2 - it.w / 2 : it.x,
    y: mode === 'top' ? y0 : mode === 'bottom' ? y1 - it.h : mode === 'vcenter' ? (y0 + y1) / 2 - it.h / 2 : it.y,
  }))
}

/** Equal gaps between the selected items along x or y; the first and last stay where they are. Needs three or more. */
export function distributeGroup(p: Project, nodeIds: string[], noteIds: string[], axis: 'x' | 'y'): Project {
  const size = axis === 'x' ? 'w' : 'h'
  const list = blocks(p, items(p, nodeIds, noteIds)).sort((a, b) => a[axis] - b[axis])
  if (list.length < 3) return p
  const first = list[0]!, last = list.at(-1)!
  const gap = (last[axis] + last[size] - first[axis] - list.reduce((s, i) => s + i[size], 0)) / (list.length - 1)
  const pos = new Map<Block, number>()
  let at = first[axis]
  for (const it of list) { pos.set(it, at); at += it[size] + gap }
  return apply(p, list, it => (axis === 'x' ? { x: pos.get(it)!, y: it.y } : { x: it.x, y: pos.get(it)! }))
}
