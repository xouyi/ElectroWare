import { translator } from './i18n'
import type { Lang } from './i18n'
import { catalog } from './catalog'
import type { DeviceDef, PortDef } from './catalog'
import { WIRE_AWGS, WIRE_COLORS } from './wire'

export type PortRef = [nodeId: string, portId: string]
export type Rotation = 0 | 90 | 180 | 270

/** LEDs on a strip nobody has counted yet: half a metre at 60 per metre. */
export const DEFAULT_LEDS = 30
export const MAX_LEDS = 2000

export const SOLENOID_VOLTS = [12, 24] as const
export type SolenoidVolts = (typeof SOLENOID_VOLTS)[number]
/** A PCM ships with its jumper at 12 V. */
export const DEFAULT_SOLENOID_VOLTS: SolenoidVolts = 12

export interface ProjectNode {
  id: string
  device: string
  x: number
  y: number
  rotation: Rotation
  label?: string
  canId?: number
  termination?: boolean
  /** LEDs on an LED strip; `DEFAULT_LEDS` when absent. */
  leds?: number
  /** Solenoid voltage: the setting of a PCM / PH, or the coil voltage of a valve; `DEFAULT_SOLENOID_VOLTS` when absent. */
  volts?: SolenoidVolts
  /** Slot id -> installed fuse amps. */
  slots?: Record<string, number>
  /** Supply (battery-side) current limit of a motor controller in amps, for the battery estimate (engine/estimate.ts). */
  supplyAmps?: number
  /** Not running at the moment being estimated: counts no current. */
  idle?: boolean
}

export interface Wire {
  id: string
  from: PortRef
  to: PortRef
  awg: number
  color: string
  waypoints: [number, number][]
  /** Drawn as a stub and a tag at each end, not as a path (shared/virtual.ts); electrically an ordinary wire. */
  virtual?: boolean
  /** Length measured on the robot; without it lengths come from the drawing (wireMm in bom.ts). */
  lengthMm?: number
}

/** The battery as the estimate sees it: open-circuit voltage, internal resistance, and what draws current besides motors. */
export interface BatteryModel { volts: number; milliohms: number; otherAmps: number }
/** Accepted [min, max] of the values typed into the battery estimate. */
export const ESTIMATE_LIMITS = { volts: [6, 15], milliohms: [1, 200], otherAmps: [0, 100], supplyAmps: [0, 400], lengthMm: [1, 50_000] } as const

/** A named rectangle (cells) that groups parts on the canvas, e.g. a subsystem. It has no electrical meaning. */
export interface Zone {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  color?: ZoneColor
  /** One line shown under the name. */
  description?: string
}

/** A free text box (cells) on the canvas; it has no electrical meaning. */
export interface Note {
  id: string
  text: string
  x: number
  y: number
  w: number
  h: number
  color?: ZoneColor
}

/** Zone colour ids (the --color-zone-* tokens in main.css). */
export const ZONE_COLORS = ['slate', 'blue', 'green', 'amber', 'red', 'violet', 'orange', 'cyan'] as const
export type ZoneColor = (typeof ZONE_COLORS)[number]
const ZONE_MAX = 50
const ZONE_NAME_MAX = 40
export const ZONE_DESC_MAX = 120
const NOTE_MAX = 100
export const NOTE_MIN_W = 3
export const NOTE_MIN_H = 2
export const NOTE_TEXT_MAX = 500
/** Size in cells of a note dropped with a plain click: 10x5 at normal zoom, bigger zoomed out so the text stays readable. */
export const defaultNoteSize = (zoom: number) => {
  const fit = (px: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(px / (16 * Math.max(zoom, 0.01)))))
  return { w: fit(160, 10, 40), h: fit(80, 5, 20) }
}

/** The season every project is checked against (engine/rules/season.ts); saved in the file so a later season can tell. */
export const RULESET = '2027'

export interface Project {
  version: 1
  name: string
  ruleset: typeof RULESET
  nodes: ProjectNode[]
  wires: Wire[]
  zones?: Zone[]
  notes?: Note[]
  battery?: BatteryModel
}

export const emptyProject = (lang: Lang = 'tr'): Project => ({ version: 1, name: translator(lang)('Yeni proje', 'New project'), ruleset: RULESET, nodes: [], wires: [] })

/** A short random part id not used in `p`. */
export const newNodeId = (p: Project) => {
  let id: string
  do id = Math.random().toString(36).slice(2, 8)
  while (p.nodes.some(n => n.id === id))
  return id
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isRef = (v: unknown): v is PortRef => Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string'
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const inLimits = (key: keyof typeof ESTIMATE_LIMITS, v: unknown) => isNum(v) && (v as number) >= ESTIMATE_LIMITS[key][0] && (v as number) <= ESTIMATE_LIMITS[key][1]
// The colour goes into style values (var(--color-wire-<id>)), so only palette ids are accepted.
const isWireColor = (v: unknown) => WIRE_COLORS.some(c => c.id === v)

/** Validates untrusted JSON; throws an Error with a message for the user. Only repair: old Kraken CAN pin ids (see below). */
export function parseProject(input: unknown, lang: Lang = 'tr'): Project {
  const L = translator(lang)
  if (!isObj(input)) throw new Error(L('Geçersiz proje dosyası.', 'Invalid project file.'))
  if (input.version !== 1) throw new Error(L('Desteklenmeyen proje sürümü.', 'Unsupported project version.'))
  if (typeof input.name !== 'string') throw new Error(L('Proje adı eksik.', 'The project has no name.'))
  if (!Array.isArray(input.nodes) || !Array.isArray(input.wires)) throw new Error(L('Proje parça ya da kablo listesi eksik.', 'The project is missing its part or wire list.'))
  const defs = new Map<string, DeviceDef>()
  for (const n of input.nodes) {
    if (!isObj(n) || typeof n.id !== 'string' || typeof n.device !== 'string' || !isNum(n.x) || !isNum(n.y)
      || ![0, 90, 180, 270].includes(n.rotation as number)) throw new Error(L('Geçersiz parça kaydı.', 'Invalid part record.'))
    if (defs.has(n.id)) throw new Error(L(`Yinelenen parça kimliği: ${n.id}`, `Duplicate part id: ${n.id}`))
    const def = Object.hasOwn(catalog, n.device) ? catalog[n.device] : undefined
    if (!def) throw new Error(L(`Bilinmeyen parça: ${n.device}`, `Unknown part: ${n.device}`))
    if ((n.label !== undefined && typeof n.label !== 'string')
      || (n.canId !== undefined && !(Number.isInteger(n.canId) && (n.canId as number) >= 0 && (n.canId as number) <= 62))
      || (n.termination !== undefined && typeof n.termination !== 'boolean')
      || (n.volts !== undefined && !SOLENOID_VOLTS.some(v => v === n.volts))
      || (n.supplyAmps !== undefined && !inLimits('supplyAmps', n.supplyAmps))
      || (n.idle !== undefined && typeof n.idle !== 'boolean')
      || (n.leds !== undefined && !(Number.isInteger(n.leds) && (n.leds as number) >= 1 && (n.leds as number) <= MAX_LEDS))) throw new Error(L(`Geçersiz parça alanı: ${n.id}`, `Invalid part field: ${n.id}`))
    if (n.slots !== undefined) {
      const ids = new Set((def.slots ?? []).map(s => s.id))
      if (!isObj(n.slots) || Object.entries(n.slots).some(([k, v]) => !ids.has(k) || typeof v !== 'number' || !(v > 0) || !Number.isFinite(v)))
        throw new Error(L(`Geçersiz sigorta yuvası: ${n.id}`, `Invalid fuse slot: ${n.id}`))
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
      || !isWireColor(w.color) || !Array.isArray(w.waypoints)
      || (w.lengthMm !== undefined && !inLimits('lengthMm', w.lengthMm))) throw new Error(L('Geçersiz kablo kaydı.', 'Invalid wire record.'))
    if (!w.waypoints.every(q => Array.isArray(q) && q.length === 2 && isNum(q[0]) && isNum(q[1]))) throw new Error(L(`Geçersiz yol noktası: ${w.id}`, `Invalid corner point: ${w.id}`))
    if (wireIds.has(w.id)) throw new Error(L(`Yinelenen kablo kimliği: ${w.id}`, `Duplicate wire id: ${w.id}`))
    wireIds.add(w.id)
    if (typeof w.virtual !== 'boolean') delete w.virtual
    if (!hasPort(w.from) || !hasPort(w.to)) throw new Error(L(`Kablo olmayan bir pine bağlı: ${w.id}`, `Wire connected to a pin that does not exist: ${w.id}`))
  }
  if (input.battery !== undefined) {
    const b = input.battery
    if (!isObj(b) || !(['volts', 'milliohms', 'otherAmps'] as const).every(k => inLimits(k, b[k]))) throw new Error(L('Geçersiz akü kaydı.', 'Invalid battery record.'))
  }
  if (input.zones !== undefined) {
    if (!Array.isArray(input.zones) || input.zones.length > ZONE_MAX) throw new Error(L('Geçersiz alan listesi.', 'Invalid zone list.'))
    const ids = new Set<string>()
    for (const z of input.zones) {
      if (!isObj(z) || typeof z.id !== 'string' || ids.has(z.id) || typeof z.name !== 'string' || z.name.length > ZONE_NAME_MAX
        || ![z.x, z.y, z.w, z.h].every(isNum) || (z.w as number) < 2 || (z.h as number) < 2
        || (z.color !== undefined && !(ZONE_COLORS as readonly unknown[]).includes(z.color))
        || (z.description !== undefined && (typeof z.description !== 'string' || z.description.length > ZONE_DESC_MAX))) throw new Error(L('Geçersiz alan kaydı.', 'Invalid zone record.'))
      ids.add(z.id)
    }
  }
  if (input.notes !== undefined) {
    if (!Array.isArray(input.notes) || input.notes.length > NOTE_MAX) throw new Error(L('Geçersiz not listesi.', 'Invalid note list.'))
    const ids = new Set<string>()
    for (const n of input.notes) {
      if (!isObj(n) || typeof n.id !== 'string' || ids.has(n.id) || typeof n.text !== 'string' || n.text.length > NOTE_TEXT_MAX
        || ![n.x, n.y, n.w, n.h].every(isNum) || (n.w as number) < NOTE_MIN_W || (n.h as number) < NOTE_MIN_H
        || (n.color !== undefined && !(ZONE_COLORS as readonly unknown[]).includes(n.color))) throw new Error(L('Geçersiz not kaydı.', 'Invalid note record.'))
      ids.add(n.id)
    }
  }
  // Files saved for an earlier season open too and are checked against the current one.
  return { ...input, ruleset: RULESET, wires } as unknown as Project
}

/** Size of a node's box in cells, rotation included. */
function nodeSize(n: ProjectNode) {
  const def = catalog[n.device]
  const turned = n.rotation === 90 || n.rotation === 270
  return def ? (turned ? { w: def.height, h: def.width } : { w: def.width, h: def.height }) : { w: 0, h: 0 }
}

/** Ids of the parts whose centre lies inside the zone. */
export function nodesInZone(p: Project, zoneId: string): string[] {
  const z = p.zones?.find(x => x.id === zoneId)
  if (!z) return []
  return p.nodes.filter((n) => {
    const { w, h } = nodeSize(n)
    const cx = n.x + w / 2, cy = n.y + h / 2
    return cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h
  }).map(n => n.id)
}

/** Ids of the notes whose centre lies inside the zone. */
export function notesInZone(p: Project, zoneId: string): string[] {
  const z = p.zones?.find(x => x.id === zoneId)
  return z && p.notes ? p.notes.filter(n => n.x + n.w / 2 >= z.x && n.x + n.w / 2 <= z.x + z.w && n.y + n.h / 2 >= z.y && n.y + n.h / 2 <= z.y + z.h).map(n => n.id) : []
}

export function addZone(p: Project, z: Omit<Zone, 'id'>, lang: Lang = 'tr'): Project {
  const zones = p.zones ?? []
  if (zones.length >= ZONE_MAX) return p
  let n = zones.length + 1
  while (zones.some(x => x.id === `z${n}`)) n++
  const name = z.name.trim().slice(0, ZONE_NAME_MAX) || `${translator(lang)('Alan', 'Zone')} ${n}`
  return { ...p, zones: [...zones, { ...z, id: `z${n}`, name, w: Math.max(2, z.w), h: Math.max(2, z.h) }] }
}

/** Same project back when nothing changes, so no undo step is recorded. */
export function mapZone(p: Project, id: string, f: (z: Zone) => Zone): Project {
  const old = p.zones?.find(z => z.id === id)
  if (!old) return p
  const next = f(old)
  return (Object.keys({ ...old, ...next }) as (keyof Zone)[]).every(k => old[k] === next[k]) ? p : { ...p, zones: p.zones!.map(z => (z === old ? next : z)) }
}

export const resizeZone = (p: Project, id: string, r: { x: number; y: number; w: number; h: number }) =>
  mapZone(p, id, z => ({ ...z, x: r.x, y: r.y, w: Math.max(2, r.w), h: Math.max(2, r.h) }))

export const renameZone = (p: Project, id: string, name: string) =>
  mapZone(p, id, z => ({ ...z, name: name.trim().slice(0, ZONE_NAME_MAX) || z.name }))

export const setZoneDescription = (p: Project, id: string, text: string) =>
  mapZone(p, id, ({ description: _drop, ...z }) => {
    const description = text.trim().slice(0, ZONE_DESC_MAX)
    return description ? { ...z, description } : z
  })

export const recolorZone = (p: Project, id: string, color: ZoneColor) => mapZone(p, id, z => ({ ...z, color }))

export const removeZone = (p: Project, id: string): Project =>
  p.zones?.some(z => z.id === id) ? { ...p, zones: p.zones.filter(z => z.id !== id) } : p

export function addNote(p: Project, n: Omit<Note, 'id'>): Project {
  const notes = p.notes ?? []
  if (notes.length >= NOTE_MAX) return p
  let k = notes.length + 1
  while (notes.some(x => x.id === `n${k}`)) k++
  return { ...p, notes: [...notes, { ...n, id: `n${k}`, text: n.text.slice(0, NOTE_TEXT_MAX), w: Math.max(NOTE_MIN_W, n.w), h: Math.max(NOTE_MIN_H, n.h) }] }
}

/** Same project back when nothing changes, so no undo step is recorded. */
function mapNote(p: Project, id: string, f: (n: Note) => Note): Project {
  const old = p.notes?.find(n => n.id === id)
  if (!old) return p
  const next = f(old)
  return (Object.keys({ ...old, ...next }) as (keyof Note)[]).every(k => old[k] === next[k]) ? p : { ...p, notes: p.notes!.map(n => (n === old ? next : n)) }
}

export const moveNote = (p: Project, id: string, x: number, y: number) => mapNote(p, id, n => ({ ...n, x, y }))
export const resizeNote = (p: Project, id: string, r: { x: number; y: number; w: number; h: number }) =>
  mapNote(p, id, n => ({ ...n, x: r.x, y: r.y, w: Math.max(NOTE_MIN_W, r.w), h: Math.max(NOTE_MIN_H, r.h) }))
export const setNoteText = (p: Project, id: string, text: string) => mapNote(p, id, n => ({ ...n, text: text.slice(0, NOTE_TEXT_MAX) }))
export const recolorNote = (p: Project, id: string, color: ZoneColor) => mapNote(p, id, n => ({ ...n, color }))
export const removeNote = (p: Project, id: string): Project =>
  p.notes?.some(n => n.id === id) ? { ...p, notes: p.notes.filter(n => n.id !== id) } : p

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
  if (p.kind === 'motor_phase') return { awg: 12, color: ({ a: 'red', b: 'black', c: 'white', m_pos: 'red', m_neg: 'black' } as Record<string, string>)[p.id] ?? 'white' }
  return { awg: 22, color: 'white' }
}

/**
 * Adds a wire, plus its partner wire when `paired`. Returns the same project for self loops, duplicates and full terminals.
 * `waypoints` (cells) are the drawn corners; the partner gets them half a cell over, toward its own pin, so a drawn
 * pair runs as two parallel lanes.
 */
export function addWire(p: Project, from: PortRef, to: PortRef, paired: boolean, waypoints: [number, number][] = [], style?: { awg: number; color: string }): Project {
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
    const d = defaults(pa, pb)
    // A power lead on a sensor header, a solenoid channel or a servo output is a thin cable, not branch wire.
    if ([a, b].some(r => /^(dio|pwm|i2c|io|sol|servo|analog)\d/.test(r[1]))) d.awg = 22
    // A given style (a branch drawn from a splice) applies to the first wire only, still clamped to the terminals' gauge range.
    if (style && wires.length === p.wires.length) Object.assign(d, style)
    // Clamped into the gauge range both terminals accept (a 12 AWG default does not fit a low-current PDH channel).
    const lo = Math.max(pa.awg?.[0] ?? 0, pb.awg?.[0] ?? 0), hi = Math.min(pa.awg?.[1] ?? 99, pb.awg?.[1] ?? 99)
    if (lo <= hi) d.awg = Math.min(hi, Math.max(lo, d.awg))
    wires.push({ id: `w${next}`, from: a, to: b, waypoints: corners, ...d })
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

/** Gauges the app offers that both terminals of the wire accept, and the wire's own gauge. */
export function wireAwgOptions(p: Project, w: Wire): number[] {
  const ranges = [w.from, w.to].map(r => catalog[p.nodes.find(n => n.id === r[0])?.device ?? '']?.ports.find(x => x.id === r[1])?.awg)
  const ok = (a: number) => ranges.every(r => !r || (a >= r[0] && a <= r[1]))
  return [...new Set([...WIRE_AWGS.filter(ok), w.awg])].sort((a, b) => a - b)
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

/** The roboRIO this MXP board (navX2) sits on: their MXP connectors are drawn within a cell of each other, no wire needed. */
export function mxpHost(p: Project, id: string): ProjectNode | undefined {
  const at = (n: ProjectNode) => portPosition(n, catalog[n.device]!, 'mxp')
  const hasMxp = (n: ProjectNode) => catalog[n.device]?.ports.some(x => x.id === 'mxp')
  const board = p.nodes.find(n => n.id === id)
  if (!board || !hasMxp(board)) return undefined
  const a = at(board)
  return p.nodes.find((n) => {
    if (catalog[n.device]?.role !== 'controller' || !hasMxp(n)) return false
    const b = at(n)
    return Math.hypot(a.x - b.x, a.y - b.y) <= 1
  })
}

/** Box of a node in cells, turned with the part. */
export function nodeBox(n: ProjectNode) {
  const def = catalog[n.device]
  const turned = n.rotation === 90 || n.rotation === 270
  const w = def ? (turned ? def.height : def.width) : 1, h = def ? (turned ? def.width : def.height) : 1
  return { x: n.x, y: n.y, w, h }
}

/**
 * The top-left cell nearest to (x, y) where a new `device` does not overlap any part (with a 2-cell gap), so parts
 * added one after another by clicking land side by side rather than on top of each other.
 */
export function freeSpot(p: Project, device: string, x: number, y: number): { x: number; y: number } {
  const def = catalog[device]
  return def ? freeBox(p, def.width, def.height, x, y) : { x, y }
}

/** The top-left cell nearest to (x, y) where a w x h box keeps a 2-cell gap to every part (see freeSpot). */
export function freeBox(p: Project, w: number, h: number, x: number, y: number): { x: number; y: number } {
  const GAP = 2
  const boxes = p.nodes.map(nodeBox)
  const free = (cx: number, cy: number) => boxes.every(b =>
    cx + w + GAP <= b.x || b.x + b.w + GAP <= cx || cy + h + GAP <= b.y || b.y + b.h + GAP <= cy)
  // Rings of growing radius (2-cell steps), nearest candidate first; 60 rings covers any sane canvas.
  for (let r = 0; r <= 120; r += 2) {
    const ring: { x: number; y: number }[] = []
    for (let dx = -r; dx <= r; dx += 2) for (const dy of r ? [-r, r] : [0]) ring.push({ x: x + dx, y: y + dy })
    for (let dy = -r + 2; dy <= r - 2; dy += 2) for (const dx of [-r, r]) ring.push({ x: x + dx, y: y + dy })
    const hit = ring.filter(c => free(c.x, c.y)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]
    if (hit) return hit
  }
  return { x, y }
}
