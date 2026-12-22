import { catalog } from './catalog'
import type { DeviceDef, PortDef } from './catalog'

export type PortRef = [nodeId: string, portId: string]
export type Rotation = 0 | 90 | 180 | 270

export interface ProjectNode {
  id: string
  device: string
  x: number
  y: number
  rotation: Rotation
  label?: string
  canId?: number
  termination?: boolean
  /** Slot id -> installed fuse amps. */
  slots?: Record<string, number>
}

export interface Wire {
  id: string
  from: PortRef
  to: PortRef
  awg: number
  color: string
  waypoints: [number, number][]
}

export interface Project {
  version: 1
  name: string
  ruleset: '2026'
  nodes: ProjectNode[]
  wires: Wire[]
}

export const emptyProject = (): Project => ({ version: 1, name: 'Yeni proje', ruleset: '2026', nodes: [], wires: [] })

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isRef = (v: unknown): v is PortRef => Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string'
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** Validates untrusted JSON; throws an Error with a Turkish message. Only repair: old Kraken CAN pin ids (see below). */
export function parseProject(input: unknown): Project {
  if (!isObj(input)) throw new Error('Geçersiz proje dosyası.')
  if (input.version !== 1) throw new Error('Desteklenmeyen proje sürümü.')
  if (typeof input.name !== 'string') throw new Error('Proje adı eksik.')
  if (!Array.isArray(input.nodes) || !Array.isArray(input.wires)) throw new Error('Proje parça ya da kablo listesi eksik.')
  const defs = new Map<string, DeviceDef>()
  for (const n of input.nodes) {
    if (!isObj(n) || typeof n.id !== 'string' || typeof n.device !== 'string' || !isNum(n.x) || !isNum(n.y)
      || ![0, 90, 180, 270].includes(n.rotation as number)) throw new Error('Geçersiz parça kaydı.')
    if (defs.has(n.id)) throw new Error(`Yinelenen parça kimliği: ${n.id}`)
    const def = Object.hasOwn(catalog, n.device) ? catalog[n.device] : undefined
    if (!def) throw new Error(`Bilinmeyen parça: ${n.device}`)
    if ((n.label !== undefined && typeof n.label !== 'string')
      || (n.canId !== undefined && !(Number.isInteger(n.canId) && (n.canId as number) >= 0 && (n.canId as number) <= 62))
      || (n.termination !== undefined && typeof n.termination !== 'boolean')) throw new Error(`Geçersiz parça alanı: ${n.id}`)
    if (n.slots !== undefined) {
      const ids = new Set((def.slots ?? []).map(s => s.id))
      if (!isObj(n.slots) || Object.entries(n.slots).some(([k, v]) => !ids.has(k) || typeof v !== 'number' || !(v > 0) || !Number.isFinite(v)))
        throw new Error(`Geçersiz sigorta yuvası: ${n.id}`)
    }
    defs.set(n.id, def)
  }
  // Older saves put up to two wires on a Kraken's single can_h/can_l pin: the first keeps pair 1, a second moves to pair 2.
  const taken = new Set<string>()
  const migrate = (r: unknown) => {
    if (!isRef(r) || !defs.get(r[0])?.id.startsWith('kraken_')) return r
    const id = r[1] === 'can_h' || r[1] === 'can_l' ? (taken.has(`${r[0]}\0${r[1]}_1`) ? `${r[1]}_2` : `${r[1]}_1`) : r[1]
    taken.add(`${r[0]}\0${id}`)
    return [r[0], id]
  }
  const wires = input.wires.map(w => (isObj(w) ? { ...w, from: migrate(w.from), to: migrate(w.to) } : w))
  const wireIds = new Set<string>()
  const hasPort = (r: PortRef) => !!defs.get(r[0])?.ports.some(p => p.id === r[1])
  for (const w of wires) {
    if (!isObj(w) || typeof w.id !== 'string' || !isRef(w.from) || !isRef(w.to) || !isNum(w.awg)
      || typeof w.color !== 'string' || !Array.isArray(w.waypoints)) throw new Error('Geçersiz kablo kaydı.')
    if (!w.waypoints.every(q => Array.isArray(q) && q.length === 2 && isNum(q[0]) && isNum(q[1]))) throw new Error(`Geçersiz yol noktası: ${w.id}`)
    if (wireIds.has(w.id)) throw new Error(`Yinelenen kablo kimliği: ${w.id}`)
    wireIds.add(w.id)
    if (!hasPort(w.from) || !hasPort(w.to)) throw new Error(`Kablo olmayan bir pine bağlı: ${w.id}`)
  }
  return { ...input, wires } as unknown as Project
}

export function canConnect(a: PortDef, b: PortDef): boolean {
  return a.kind === 'any' || b.kind === 'any' || a.kind === b.kind
}

/** Opposite-polarity (or H/L) port of the same channel, if the device has one. */
export function partnerPort(def: DeviceDef, portId: string): string | undefined {
  const port = def.ports.find(p => p.id === portId)
  if (!port) return undefined
  const swap: Record<string, string> = { can_h: 'can_l', can_l: 'can_h', pos: 'neg', neg: 'pos' }
  const id = portId.replace(/can_h|can_l|pos|neg/, m => swap[m]!)
  const other = id === portId ? undefined : def.ports.find(p => p.id === id)
  return other && other.group === port.group ? other.id : undefined
}

const same = (a: PortRef, b: PortRef) => a[0] === b[0] && a[1] === b[1]

/** True when the port already holds `maxWires ?? 1` wires. WAGO ('any') ports are never full here; validation reports overfill. */
export function portFull(p: Project, ref: PortRef): boolean {
  const def = catalog[p.nodes.find(n => n.id === ref[0])?.device ?? '']
  const port = def?.ports.find(x => x.id === ref[1])
  if (!port || port.kind === 'any') return false
  return p.wires.filter(w => same(w.from, ref) || same(w.to, ref)).length >= (port.maxWires ?? 1)
}
const linked = (p: Project, a: PortRef, b: PortRef) =>
  p.wires.some(w => (same(w.from, a) && same(w.to, b)) || (same(w.from, b) && same(w.to, a)))

function defaults(a: PortDef, b: PortDef): { awg: number; color: string } {
  // An 'any' end takes the opposite end's port; both 'any' -> plain 22 AWG white.
  const p = a.kind === 'any' ? b : a
  const big = [a.id, b.id].some(id => /^(main_|batt$|aux$)/.test(id))
  if (p.kind === 'power_pos') return { awg: big ? 6 : 12, color: 'red' }
  if (p.kind === 'power_neg') return { awg: big ? 6 : 12, color: 'black' }
  if (p.kind === 'can_h') return { awg: 22, color: 'yellow' }
  if (p.kind === 'can_l') return { awg: 22, color: 'green' }
  if (p.kind === 'motor_phase') return { awg: 12, color: ({ a: 'red', b: 'black', c: 'white' } as Record<string, string>)[p.id] ?? 'white' }
  return { awg: 22, color: 'white' }
}

/**
 * Adds a wire, plus its partner wire when `paired`. Returns the same project for self loops, duplicates and full terminals.
 * `waypoints` (cells) are the drawn corners; the partner gets them half a cell over, toward its own pin, so a drawn
 * pair runs as two parallel lanes.
 */
export function addWire(p: Project, from: PortRef, to: PortRef, paired: boolean, waypoints: [number, number][] = []): Project {
  const defOf = (id: string) => {
    const n = p.nodes.find(n => n.id === id)
    return n ? catalog[n.device] : undefined
  }
  const portOf = (r: PortRef) => defOf(r[0])?.ports.find(x => x.id === r[1])
  const wires = [...p.wires]
  let next = 1
  const add = (a: PortRef, b: PortRef, corners: [number, number][]) => {
    const pa = portOf(a), pb = portOf(b)
    const q = { ...p, wires }
    if (!pa || !pb || same(a, b) || linked(q, a, b) || portFull(q, a) || portFull(q, b)) return
    while (wires.some(w => w.id === `w${next}`)) next++
    wires.push({ id: `w${next}`, from: a, to: b, waypoints: corners, ...defaults(pa, pb) })
  }
  add(from, to, waypoints)
  // The battery-to-PDH negative path is never auto-paired: the positive lead must run through the main breaker.
  if (paired && ![from, to].some(r => defOf(r[0])?.role === 'battery')) {
    const df = defOf(from[0]), dt = defOf(to[0])
    const pf = df && partnerPort(df, from[1]), pt = dt && partnerPort(dt, to[1])
    if (pf && pt) {
      const n = p.nodes.find(x => x.id === from[0])!
      const a = portPosition(n, df!, from[1]), b = portPosition(n, df!, pf)
      const side = (d: number) => (d < 0 ? -0.5 : 0.5)
      add([from[0], pf], [to[0], pt], waypoints.map(([x, y]) => [x + side(b.x - a.x), y + side(b.y - a.y)]))
    }
  }
  return wires.length === p.wires.length ? p : { ...p, wires }
}

export function removeNode(p: Project, nodeId: string): Project {
  return { ...p, nodes: p.nodes.filter(n => n.id !== nodeId), wires: p.wires.filter(w => w.from[0] !== nodeId && w.to[0] !== nodeId) }
}

/** Device-frame cell (x, y) -> offset inside the rotated device box, in cells. */
export function rotatePoint(def: DeviceDef, rotation: Rotation, x: number, y: number): { x: number; y: number } {
  const [dx, dy] = rotation === 90 ? [def.height - y, x]
    : rotation === 180 ? [def.width - x, def.height - y]
      : rotation === 270 ? [y, def.width - x] : [x, y]
  return { x: dx, y: dy }
}

export function portPosition(node: ProjectNode, def: DeviceDef, portId: string): { x: number; y: number } {
  const port = def.ports.find(p => p.id === portId)
  if (!port) throw new Error(`Unknown port: ${portId}`)
  const d = rotatePoint(def, node.rotation, port.x, port.y)
  return { x: node.x + d.x, y: node.y + d.y }
}
