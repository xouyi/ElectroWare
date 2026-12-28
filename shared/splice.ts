// Splicing a wire with a WAGO 221 lever connector: the wire is cut where it is clicked, a connector is placed on the cut
// and the two halves end on it. The connector's third port stays free for a branch. Electrically nothing changes (the
// connector joins all its ports). Pure, so it is tested without the canvas.
import { translator } from './i18n'
import type { Lang } from './i18n'
import { catalog } from './catalog'
import type { DeviceDef, PortKind } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { canConnect, newNodeId, partnerPort, portFull, portPosition, removeNode } from './project'
import type { PortRef, Project, ProjectNode, Rotation, Wire } from './project'
import type { Pt } from './route'
import { simplify } from './wireEdit'

const CELL = 16
const same = (a: PortRef, b: PortRef) => a[0] === b[0] && a[1] === b[1]
const defOf = (p: Project, nodeId: string) => catalog[p.nodes.find(n => n.id === nodeId)?.device ?? '']
const portOf = (p: Project, r: PortRef) => defOf(p, r[0])?.ports.find(x => x.id === r[1])

/** The 3-conductor WAGO 221 connectors, smallest rating first. */
const SPLICES = ['wago', 'wago_221_613']

/** "WAGO 221-413" for the tags and the palette. */
export const spliceName = (d: DeviceDef) => d.name.replace(/ (Inline )?Splicing Connector$/, '')

/** What a pin carries: its own kind; a WAGO port the kind found on its net; 'any' when unknown. */
export function kindAt(p: Project, r: PortRef): PortKind {
  const own = portOf(p, r)?.kind
  if (own && own !== 'any') return own
  const nets = buildNets(p)
  return nets.ports(nets.of(r)).map(q => portOf(p, q)?.kind).find(k => k && k !== 'any') ?? 'any'
}

/** What a wire carries: the kind of an end that is not a WAGO port, else the kind found on its net; 'any' when unknown. */
export function wireKind(p: Project, w: Wire): PortKind {
  return [w.from, w.to].map(r => portOf(p, r)?.kind).find(k => k && k !== 'any') ?? kindAt(p, w.from)
}

/** Why the wire cannot be spliced, in words for the user; undefined when it can. */
export function spliceRefusal(p: Project, wireId: string, lang: Lang = 'tr'): string | undefined {
  const L = translator(lang)
  const w = p.wires.find(x => x.id === wireId)
  if (!w) return L('Kablo bulunamadı.', 'Wire not found.')
  if (wireKind(p, w) === 'ethernet') return L('Ethernet kablosuna ek yapılmaz.', 'Ethernet cables cannot be spliced.')
  if (!spliceDevice(p, w)) return L(`${w.awg} AWG kabloya uygun bir WAGO 221 yok.`, `No WAGO 221 takes ${w.awg} AWG wire.`)
  return undefined
}

/** The smallest 3-conductor WAGO 221 that takes the wire's gauge and the current of the channel it feeds from. */
export function spliceDevice(p: Project, w: Wire): DeviceDef | undefined {
  const amps = traceFeeds(p, buildNets(p)).find(f => f.wireIds.includes(w.id))?.amps
  return SPLICES.map(id => catalog[id]!).find((d) => {
    const range = d.ports[0]!.awg
    return (!range || (w.awg >= range[0] && w.awg <= range[1])) && (amps === undefined || d.maxAmps === undefined || amps <= d.maxAmps)
  })
}

/** Whether a new wire leaving a pin of `from` kind may end on a wire carrying `kind` (WAGO ends take anything). */
export const spliceCompatible = (from: PortKind, kind: PortKind) => from === 'any' || kind === 'any' || from === kind

/** Why a wire that starts at `from` cannot end on wire `targetId`, in the words the tag shows; undefined when it can. */
export function dropRefusal(p: Project, from: PortRef, targetId: string, lang: Lang = 'tr'): string | undefined {
  const L = translator(lang)
  const w = p.wires.find(x => x.id === targetId)
  if (w && [w.from, w.to].some(r => same(r, from))) return L('başlangıç ucu', 'start pin')
  if (w && !spliceCompatible(kindAt(p, from), wireKind(p, w))) return L('uyumsuz', 'incompatible')
  // A full pin would leave the connector without the wire it was made for.
  if (portFull(p, from)) return L('dolu', 'full')
  return spliceRefusal(p, targetId, lang)
}

/**
 * Plugs one end of a wire into another pin, by the rules for drawing a new one. The same project when it is the pin the
 * end is on already, undefined when the pins cannot be joined. The wire keeps its colour and (where the pin takes it)
 * gauge; its corners go, so it is routed afresh.
 */
export function moveEnd(p: Project, wireId: string, end: 'from' | 'to', to: PortRef): Project | undefined {
  const w = p.wires.find(x => x.id === wireId)
  if (!w) return undefined
  if (same(w[end], to)) return p
  const fixed = w[end === 'from' ? 'to' : 'from']
  const rest = { ...p, wires: p.wires.filter(v => v !== w) }
  const a = portOf(p, fixed), b = portOf(p, to)
  const linked = rest.wires.some(v => (same(v.from, fixed) && same(v.to, to)) || (same(v.from, to) && same(v.to, fixed)))
  if (!a || !b || same(fixed, to) || linked || portFull(rest, to) || !canConnect({ ...a, kind: kindAt(rest, fixed) }, { ...b, kind: kindAt(rest, to) })) return undefined
  const lo = Math.max(a.awg?.[0] ?? 0, b.awg?.[0] ?? 0), hi = Math.min(a.awg?.[1] ?? 99, b.awg?.[1] ?? 99)
  const moved: Wire = { ...w, [end]: to, awg: lo <= hi ? Math.min(hi, Math.max(lo, w.awg)) : w.awg, waypoints: [] }
  return { ...p, wires: p.wires.map(v => (v === w ? moved : v)) }
}

/** `b` is the partner pin of `a` (+/-, CANH/CANL), or both are ports of different connectors where a pair was spliced. */
function partnerEnd(p: Project, a: PortRef, b: PortRef): boolean {
  const def = defOf(p, a[0])
  const other = def && partnerPort(def, a[1])
  if (other) return b[0] === a[0] && b[1] === other
  return def?.role === 'junction' && defOf(p, b[0])?.role === 'junction' && a[0] !== b[0]
}

/** The other wire of a +/- or CANH/CANL pair: the one that runs between the partner pins at both ends. */
export const pairOf = (p: Project, w: Wire): Wire | undefined => p.wires.find(v => v.id !== w.id
  && ((partnerEnd(p, w.from, v.from) && partnerEnd(p, w.to, v.to)) || (partnerEnd(p, w.from, v.to) && partnerEnd(p, w.to, v.from))))

export interface SpliceResult {
  project: Project
  /** The connector. */
  nodeId: string
  /** Its port left for a branch. */
  free: string
  /** The two halves, in the order of the original wire (from-side first). */
  wireIds: [string, string]
  /** Gauge and colour of the spliced wire, for a branch drawn from the free port. */
  style: { awg: number; color: string }
}

const distTo = (q: Pt, a: Pt, b: Pt) => Math.hypot(
  q.x - Math.max(Math.min(a.x, b.x), Math.min(q.x, Math.max(a.x, b.x))),
  q.y - Math.max(Math.min(a.y, b.y), Math.min(q.y, Math.max(a.y, b.y))),
)
const cells = (q: Pt[]): [number, number][] => q.map(v => [v.x / CELL, v.y / CELL])

/**
 * Cuts wire `wireId` at the point of its drawn route `line` (canvas px, from-pin first) nearest to `at` and puts a
 * WAGO there. Each half keeps colour, gauge and the corners on its side. `side` is where the connector body sits next
 * to the run: -1 above (horizontal run) or left (vertical run), 1 below or right. `place` overrides where it goes (the
 * second connector of a pair sits next to the first). A wire routed automatically stays so: corners are stored only when
 * the original had hand-placed ones. Undefined when no WAGO fits.
 */
export function spliceWire(p: Project, wireId: string, line: Pt[], at: Pt, side?: -1 | 1, place?: Pick<ProjectNode, 'x' | 'y' | 'rotation'>): SpliceResult | undefined {
  const w = p.wires.find(x => x.id === wireId)
  const pts = simplify(line)
  const def = w && spliceDevice(p, w)
  if (!w || !def || pts.length < 2 || spliceRefusal(p, wireId)) return undefined
  // The run to cut: the nearest straight leg of the drawn route.
  let k = 0
  for (let i = 1; i < pts.length - 1; i++) if (distTo(at, pts[i]!, pts[i + 1]!) < distTo(at, pts[k]!, pts[k + 1]!)) k = i
  const a = pts[k]!, b = pts[k + 1]!
  const cut = a.y === b.y
  // The connector's axis: the run's own, or the first connector's when this is the second of a pair.
  const horiz = place ? place.rotation === 0 || place.rotation === 180 : cut
  const [lo, hi] = horiz ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.y, b.y), Math.max(a.y, b.y)]
  const along = horiz ? at.x : at.y
  // Two cells clear of both ends of the run when it is long enough, else the middle.
  const t = (hi - lo >= 4 * CELL ? Math.min(hi - 2 * CELL, Math.max(lo + 2 * CELL, along)) : (lo + hi) / 2) / CELL
  const run = (horiz ? a.y : a.x) / CELL
  const along2 = (q: Pt) => (horiz ? q.x : q.y)
  const forward = along2(a) === along2(b) ? along2(pts.at(-1)!) > along2(pts[0]!) : along2(b) > along2(a)
  const dir = side ?? (horiz ? -1 : 1)
  // Ports face the run: rotation 0 faces down (body above the run), 180 up, 90 left (body right), 270 right.
  const rotation: Rotation = place?.rotation ?? (horiz ? (dir < 0 ? 0 : 180) : (dir < 0 ? 270 : 90))
  const probe: ProjectNode = { id: '', device: def.id, x: 0, y: 0, rotation }
  const at2 = (id: string) => portPosition(probe, def, id)
  const mid = at2('p2')
  const out = rotation === 0 ? 1 : rotation === 180 ? -1 : rotation === 270 ? 1 : -1
  // The stub of a port ends one cell out; the run must lie at or beyond that stub end so each half climbs straight in.
  const x = place?.x ?? (horiz ? Math.round(t - mid.x) : out > 0 ? Math.floor(run - mid.x - 1) : Math.ceil(run - mid.x + 1))
  const y = place?.y ?? (horiz ? (out > 0 ? Math.floor(run - mid.y - 1) : Math.ceil(run - mid.y + 1)) : Math.round(t - mid.y))
  const id = newNodeId(p)
  const ends = ['p1', 'p3'].sort((m, n) => (horiz ? at2(m).x - at2(n).x : at2(m).y - at2(n).y))
  const [first, last] = forward ? ends : [ends[1]!, ends[0]!]
  let n = 1
  while (p.wires.some(v => v.id === `w${n}`)) n++
  // Where a half turns off the old run into its port.
  const turn = (port: string): Pt => {
    const q = at2(port)
    return cut ? { x: (x + q.x) * CELL, y: a.y } : { x: a.x, y: (y + q.y) * CELL }
  }
  const hand = w.waypoints.length > 0
  const head: Wire = { ...w, lengthMm: undefined, to: [id, first!], waypoints: hand ? cells([...pts.slice(1, k + 1), turn(first!)]) : [] }
  const tail: Wire = { ...w, lengthMm: undefined, id: `w${n}`, from: [id, last!], waypoints: hand ? cells([turn(last!), ...pts.slice(k + 1, -1)]) : [] }
  return {
    project: {
      ...p,
      nodes: [...p.nodes, { id, device: def.id, x, y, rotation }],
      wires: p.wires.flatMap(v => (v === w ? [head, tail] : [v])),
    },
    nodeId: id,
    free: 'p2',
    wireIds: [head.id, tail.id],
    style: { awg: w.awg, color: w.color },
  }
}

/**
 * The end of wire `wireId` dropped on wire `targetId`: the target is spliced where `at` is (as by hand) and the end is
 * plugged into the connector's free port. Undefined when the two cannot be joined.
 */
export function spliceEnd(p: Project, wireId: string, end: 'from' | 'to', targetId: string, line: Pt[], at: Pt): SpliceResult | undefined {
  const w = p.wires.find(x => x.id === wireId)
  if (!w || wireId === targetId) return undefined
  const rest = { ...p, wires: p.wires.filter(v => v !== w) }
  if (dropRefusal(rest, w[end === 'from' ? 'to' : 'from'], targetId)) return undefined
  const one = spliceWire(p, targetId, line, at)
  const project = one && moveEnd(one.project, wireId, end, [one.nodeId, one.free])
  return project && { ...one!, project }
}

/**
 * Splices a +/- or CANH/CANL pair: two connectors side by side, turned the same way, on the outer side of the clicked
 * wire. `lines` gives each wire's drawn route. Undefined when the wire has no partner or either half cannot be spliced.
 */
export function splicePair(p: Project, wireId: string, lines: (id: string) => Pt[] | undefined, at: Pt): { project: Project; nodeIds: string[] } | undefined {
  const w = p.wires.find(x => x.id === wireId)
  const mate = w && pairOf(p, w)
  const l1 = lines(wireId), l2 = mate && lines(mate.id)
  if (!w || !mate || !l1 || !l2 || spliceRefusal(p, mate.id)) return undefined
  const near = (l: Pt[]) => { const q = simplify(l); let k = 0; for (let i = 1; i < q.length - 1; i++) if (distTo(at, q[i]!, q[i + 1]!) < distTo(at, q[k]!, q[k + 1]!)) k = i; return [q[k]!, q[k + 1]!] as const }
  const [a1, b1] = near(l1), [a2] = near(l2)
  const horiz = a1.y === b1.y
  const side = (horiz ? a1.y <= a2.y : a1.x <= a2.x) ? -1 : 1
  // Shift the click back by half a connector so the two of them centre on it.
  const size = spliceDevice(p, w)?.width ?? 2
  const from = horiz ? { x: at.x - size * CELL / 2, y: at.y } : { x: at.x, y: at.y - size * CELL / 2 }
  const one = spliceWire(p, wireId, l1, from, side)
  if (!one) return undefined
  const first = one.project.nodes.find(n => n.id === one.nodeId)!
  const step = catalog[first.device]!.width
  const two = spliceWire(one.project, mate.id, l2, at, side, { rotation: first.rotation, x: first.x + (horiz ? step : 0), y: first.y + (horiz ? 0 : step) })
  return two && { project: two.project, nodeIds: [one.nodeId, two.nodeId] }
}

/**
 * Removes a part. A splice connector that joins exactly two wires of one kind goes away together with its wires and
 * leaves one wire in their place (both halves' corners, through the connector's place); anything else is removed as usual.
 */
export function removeJoining(p: Project, nodeId: string): Project {
  const node = p.nodes.find(n => n.id === nodeId)
  const def = node && catalog[node.device]
  if (!node || def?.role !== 'junction') return removeNode(p, nodeId)
  const on = p.wires.filter(w => w.from[0] === nodeId || w.to[0] === nodeId)
  if (on.length !== 2 || on.some(w => w.from[0] === nodeId && w.to[0] === nodeId)) return removeNode(p, nodeId)
  const [w1, w2] = on as [Wire, Wire]
  // Each wire's far end, and its corners ordered from the far end toward the connector.
  const far = (w: Wire) => (w.from[0] === nodeId ? w.to : w.from)
  const toward = (w: Wire) => (w.to[0] === nodeId ? w.waypoints : [...w.waypoints].reverse())
  const e1 = far(w1), e2 = far(w2)
  const pa = portOf(p, e1), pb = portOf(p, e2)
  if (!pa || !pb || (pa.kind !== 'any' && pb.kind !== 'any' && pa.kind !== pb.kind) || p.wires.some(w => same(w.from, e1) && same(w.to, e2))) return removeNode(p, nodeId)
  const lo = Math.max(pa.awg?.[0] ?? 0, pb.awg?.[0] ?? 0), hi = Math.min(pa.awg?.[1] ?? 99, pb.awg?.[1] ?? 99)
  const awg = lo <= hi ? Math.min(hi, Math.max(lo, w1.awg)) : w1.awg
  const at = portPosition(node, def, def.ports.some(q => q.id === 'p2') ? 'p2' : def.ports[0]!.id)
  const centre: [number, number] = [Math.round(at.x * 2) / 2, Math.round(at.y * 2) / 2]
  const manual = w1.waypoints.length || w2.waypoints.length
  const c1 = toward(w1), c2 = [...toward(w2)].reverse()
  // When the two halves already line up, a corner at the connector would only leave a bump behind.
  const p1 = c1.at(-1), p2 = c2[0]
  const via: [number, number][] = p1 && p2 && (p1[0] === p2[0] || p1[1] === p2[1]) ? [] : [centre]
  const points = simplify([...c1, ...via, ...c2].map(([x, y]) => ({ x, y })))
  const joined: Wire = { ...w1, lengthMm: undefined, from: e1, to: e2, awg, waypoints: manual ? points.map(q => [q.x, q.y]) : [] }
  return { ...p, nodes: p.nodes.filter(n => n.id !== nodeId), wires: p.wires.flatMap(w => (w === w1 ? [joined] : w === w2 ? [] : [w])) }
}
