// Build guide: turns a project into ordered, Turkish assembly steps with per-end strip lengths.
// Strip lengths and terminal facts (every number below comes from a vendor page, none is estimated):
//   REV PDH wiring + specs   https://docs.revrobotics.com/ion-control/pdh/gs/wiring  (high-current ~0.5" 12 mm, low-current and CAN ~0.35" 8 mm, battery input ~0.75" 20 mm)
//                            https://docs.revrobotics.com/ion-control/pdh/specs
//   REV MPM specs            https://docs.revrobotics.com/ion-control/mpm/specs  (input 0.5" typ, output latching 0.33" typ)
//   WAGO 221-6xx datasheet   https://www.sparkydirect.com.au/assets/brochures/221-612.pdf  (strip 12 ... 14 mm; 6 mm2, 20-10 AWG)
//   WAGO 221-4xx             WPILib "strip 11mm" for the 221; WAGO sheet copies list 11 mm for the 221-413 (not read directly, see GUIDE_SOURCES)
//   CTRE VRM User's Guide    https://wiki.penfieldrobotics.com/wiki/images/5/59/VRM_User_Guide.pdf  (Weidmuller: strip ~0.375", 24-16 AWG)
//   WPILib robot wiring      https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html
//                            (roboRIO power 5/16" 8 mm, roboRIO CAN 5/16" 8 mm, SPARK MAX power 1/2" 12 mm, breaker studs 7/16" wrench)
//   WCP Kraken X60 wiring    https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity
//   FRC 2026 manual R622     https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm
// Where no source gives a strip length the table has no `stripMm` and says so; never add a number without a page behind it.
import { catalog } from './catalog'
import type { DeviceDef, PortDef } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { minAwgFor } from './engine/rules/power'
import type { PortRef, Project, ProjectNode, Wire } from './project'
import { nodesInZone, portPosition } from './project'
import { WIRE_COLORS } from './wire'

export interface GuideSource { id: string; title: string; url: string }
export const GUIDE_SOURCES: GuideSource[] = [
  { id: 'rev-pdh-wiring', title: 'REV PDH: kablolama (WAGO kol/düğme soyma uzunlukları)', url: 'https://docs.revrobotics.com/ion-control/pdh/gs/wiring' },
  { id: 'rev-pdh-specs', title: 'REV PDH: teknik özellikler (kalınlık ve soyma aralıkları)', url: 'https://docs.revrobotics.com/ion-control/pdh/specs' },
  { id: 'rev-mpm-specs', title: 'REV MPM: teknik özellikler', url: 'https://docs.revrobotics.com/ion-control/mpm/specs' },
  { id: 'wago-221-6', title: 'WAGO 221-612 veri sayfası (soyma 12-14 mm)', url: 'https://www.sparkydirect.com.au/assets/brochures/221-612.pdf' },
  { id: 'wpilib-wiring', title: 'WPILib: FRC robot kablolamasına giriş (soyma uzunlukları, 221 için 11 mm)', url: 'https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html' },
  { id: 'ctre-vrm', title: 'CTRE VRM kullanım kılavuzu (Weidmüller, soyma ~3/8 in)', url: 'https://wiki.penfieldrobotics.com/wiki/images/5/59/VRM_User_Guide.pdf' },
  { id: 'wcp-kraken', title: 'WCP Kraken X60 kablolama (vida ölçüleri, 10 AWG güç kabloları)', url: 'https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity' },
  { id: 'rev-spark-max', title: 'REV SPARK MAX teknik özellikler (12 AWG güç/motor kablosu)', url: 'https://docs.revrobotics.com/brushless/spark-max/specs' },
  { id: 'limelight-4', title: 'Limelight 4: başlangıç (18-20 AWG güç, Ethernet)', url: 'https://docs.limelightvision.io/docs/docs-limelight/getting-started/limelight-4' },
  { id: 'wpilib-practices', title: 'WPILib: kablolama en iyi uygulamalar (bağlantıları çekerek kontrol)', url: 'https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-best-practices.html' },
  { id: 'frc-manual', title: 'FRC 2026 oyun kılavuzu, R622 (sigorta değerine göre en ince kablo)', url: 'https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm' },
]

export interface GuideEnd {
  /** "Parça Pin", with the full printed pin label. */
  label: string
  terminal: string
  stripMm?: number
  note?: string
  /** GUIDE_SOURCES id of the number or the terminal fact. */
  src?: string
}

export interface GuideWire {
  color: string
  colorName: string
  awg: number
  mm2: number
  /** Rough cut length from the routed grid path (1 cell = 8 mm), without any service slack. */
  lengthCm?: number
  /** Ready-made Ethernet or USB cable: colour and gauge do not apply. */
  cable?: 'ethernet' | 'usb'
  from: GuideEnd
  to: GuideEnd
}

export interface GuideItem {
  id: string
  text: string
  wireId?: string
  wire?: GuideWire
  /** Names of the zones (subsystems) holding the part, or either end part of a wire; absent when none. */
  zones?: string[]
}

export interface GuideStep {
  id: string
  title: string
  intro?: string
  items: GuideItem[]
  nodeIds: string[]
  wireIds: string[]
}

const NO_LENGTH = 'üretici uzunluk vermiyor'
const UNVERIFIED = 'kaynak doğrulanmadı'
const READY = 'hazır kablo, soyma yok'

interface Fact { terminal: string; stripMm?: number; note?: string; src?: string }
interface Row extends Fact { dev: RegExp; port?: RegExp }

/** First matching row wins: device id + port id pattern -> terminal and strip length. */
const FACTS: Row[] = [
  { dev: /./, port: /^usb$/, terminal: 'USB kablosu (hazır)', note: READY },
  { dev: /^(roborio|radio|limelight_4)$/, port: /^(ethernet|ds|aux[12]|rio)$/, terminal: 'Ethernet kablosu (hazır)', note: READY },
  { dev: /^network_switch$/, port: /^eth\d$/, terminal: 'Ethernet kablosu (hazır)', note: READY },
  { dev: /^pdh$/, port: /^ch(0\d|1\d)_/, terminal: 'WAGO kollu terminal (yüksek akım)', stripMm: 12, note: '0,43-0,51 in aralığı; 24-8 AWG', src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^ch2\d_/, terminal: 'WAGO düğmeli terminal (düşük akım)', stripMm: 8, note: '0,31-0,37 in aralığı; 24-18 AWG', src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^can_/, terminal: 'WAGO düğmeli terminal (CAN)', stripMm: 8, note: '24-18 AWG', src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^main_/, terminal: 'WAGO kollu terminal (akü girişi)', stripMm: 20, note: '0,72-0,79 in; 18-4 AWG', src: 'rev-pdh-wiring' },
  { dev: /^mpm$/, port: /^(pos|neg)$/, terminal: 'MPM giriş terminali', stripMm: 12, note: '0,43-0,51 in; 24-8 AWG', src: 'rev-mpm-specs' },
  { dev: /^mpm$/, terminal: 'MPM kollu WAGO çıkışı', stripMm: 8, note: '0,31-0,35 in; 26-16 AWG', src: 'rev-mpm-specs' },
  { dev: /^wago_221_6/, terminal: 'WAGO 221-6xx kollu klemens', stripMm: 12, note: '12-14 mm aralığı; 20-10 AWG', src: 'wago-221-6' },
  { dev: /^wago_221_2411$/, terminal: 'WAGO 221-2411 satır içi klemens', note: UNVERIFIED },
  { dev: /^wago/, terminal: 'WAGO 221-4xx kollu klemens', stripMm: 11, note: '24-12 AWG', src: 'wpilib-wiring' },
  { dev: /^vrm$/, terminal: 'Weidmüller basmalı terminal', stripMm: 9.5, note: '3/8 in; 24-16 AWG', src: 'ctre-vrm' },
  { dev: /^roborio$/, port: /^(pos|neg)$/, terminal: 'roboRIO vidalı güç konnektörü (V = kırmızı, C = siyah)', stripMm: 8, note: '5/16 in', src: 'wpilib-wiring' },
  { dev: /^roborio$/, port: /^can_/, terminal: 'roboRIO CAN düğmeli terminali', stripMm: 8, note: '5/16 in', src: 'wpilib-wiring' },
  { dev: /^roborio$/, port: /^rsl_/, terminal: 'roboRIO RSL portu', note: NO_LENGTH },
  { dev: /^roborio$/, terminal: 'roboRIO DIO başlığı (S, 5V, GND)', note: NO_LENGTH },
  { dev: /^radio$/, port: /^(pos|neg)$/, terminal: 'Radyo 12V güç terminali', note: NO_LENGTH },
  { dev: /^rsl$/, terminal: 'RSL vidalı terminal', note: NO_LENGTH },
  { dev: /^limelight_4$/, terminal: 'Limelight Weidmüller güç girişi (18-20 AWG)', note: UNVERIFIED, src: 'limelight-4' },
  { dev: /^kraken_/, port: /^(pos|neg)$/, terminal: 'Halka terminal, #6-32 vida (0,9 N·m)', note: 'güç kabloları hazır halka terminalli gelir; uzatırsan WAGO\'da 11 mm soy', src: 'wcp-kraken' },
  { dev: /^kraken_/, terminal: 'Halka terminal, #4-40 vida (0,6 N·m)', note: '22 AWG bükümlü CAN kabloları hazır halka terminalli gelir', src: 'wcp-kraken' },
  { dev: /^spark_max$/, port: /^(pos|neg)$/, terminal: 'SPARK MAX vidalı güç girişi', stripMm: 12, note: '1/2 in', src: 'wpilib-wiring' },
  { dev: /^spark_max$/, port: /^can_/, terminal: 'SPARK MAX CAN konnektörü (tutma klipsli)', note: READY, src: 'wpilib-wiring' },
  { dev: /^spark_max$/, terminal: 'SPARK MAX motor çıkışı (12 AWG)', note: NO_LENGTH, src: 'rev-spark-max' },
  { dev: /^spark_flex$/, terminal: 'SPARK Flex terminali', note: UNVERIFIED },
  { dev: /^battery$/, port: /^pos$/, terminal: 'Anderson SB50 konnektörü', note: 'pozitif kabloya terminal lug takılır; ' + NO_LENGTH, src: 'wpilib-wiring' },
  { dev: /^battery$/, terminal: 'Anderson SB50 konnektörü', note: NO_LENGTH, src: 'wpilib-wiring' },
  { dev: /^main_breaker$/, terminal: 'Halka terminal, somunlu saplama (7/16 in anahtar)', note: NO_LENGTH, src: 'wpilib-wiring' },
  { dev: /^can_terminator$/, terminal: 'Sonlandırıcının 22 AWG kablo ucu', note: UNVERIFIED },
  { dev: /^neo/, terminal: 'Motor kablosu', note: NO_LENGTH },
]

/** Terminal and strip length for one pin; falls back to "not verified" so a missing row never shows a number. */
export function terminalFact(deviceId: string, portId: string): Fact {
  const row = FACTS.find(r => r.dev.test(deviceId) && (!r.port || r.port.test(portId)))
  if (row) return { terminal: row.terminal, stripMm: row.stripMm, note: row.note, src: row.src }
  const kind = catalog[deviceId]?.ports.find(x => x.id === portId)?.kind
  const generic = kind === 'power_pos' || kind === 'power_neg' ? 'Güç terminali' : kind === 'can_h' || kind === 'can_l' ? 'CAN terminali' : kind === 'signal' ? 'Sinyal pini' : 'Bağlantı yeri'
  return { terminal: generic, note: UNVERIFIED }
}

// Nominal conductor area per AWG (mm2).
const MM2: Record<number, number> = { 4: 21.2, 6: 13.3, 8: 8.37, 10: 5.26, 12: 3.31, 14: 2.08, 16: 1.31, 18: 0.82, 20: 0.52, 22: 0.33, 24: 0.205, 26: 0.13, 28: 0.081 }
const CELL_MM = 8

const channelNo = (g: string) => `${Number(g.replace(/\D/g, ''))}. kanal`
// VRM output groups in the order the guide lists them.
const VRM_ORDER = ['out_12v_2a', 'out_12v_500ma', 'out_5v_2a', 'out_5v_500ma']
// Which end of a wire comes first when no power source or bus order says so (battery -> breaker -> PD -> ... -> loads).
const ROLE_RANK: Partial<Record<NonNullable<DeviceDef['role']>, number>> = {
  battery: 0, main_breaker: 1, pd: 2, sub_pd: 3, regulator: 3, controller: 4, radio: 5, motor_controller: 6, motor: 7,
}

export function buildGuide(p: Project): GuideStep[] {
  if (!p.nodes.length) {
    return [{ id: 'empty', title: 'Önce parçaları yerleştirin', intro: 'Rehber, tuvaldeki parçalardan ve kablolardan üretilir. Parçaları yerleştirip kabloları çizin, sonra buraya dönün.', items: [], nodeIds: [], wireIds: [] }]
  }
  const node = (id: string) => p.nodes.find(n => n.id === id)
  const def = (id: string): DeviceDef | undefined => catalog[node(id)?.device ?? '']
  const port = (r: PortRef): PortDef | undefined => def(r[0])?.ports.find(x => x.id === r[1])
  const roleOf = (r: PortRef | string) => def(typeof r === 'string' ? r : r[0])?.role

  // Part names: label, else the short catalog name; equal names get a number so two unlabelled SPARK MAXes stay apart.
  const base = new Map(p.nodes.map(n => [n.id, n.label ?? catalog[n.device]?.shortName ?? catalog[n.device]?.name ?? n.id]))
  const taken = new Map<string, number>(), total = new Map<string, number>()
  for (const v of base.values()) total.set(v, (total.get(v) ?? 0) + 1)
  const names = new Map(p.nodes.map((n) => {
    const b = base.get(n.id)!
    if ((total.get(b) ?? 0) < 2) return [n.id, b]
    taken.set(b, (taken.get(b) ?? 0) + 1)
    return [n.id, `${b} ${taken.get(b)}`]
  }))
  const nameOf = (id: string) => names.get(id) ?? id
  /** Pin text as a person finds it on the part: "0. kanal +" for a PDH or MPM channel, "CAN H", "2. giriş" on a splice. */
  const pinOf = (r: PortRef): string => {
    const d = def(r[0]), pt = port(r)
    if (!d || !pt) return r[1]
    const sign = pt.kind === 'power_pos' ? '+' : '−'
    if ((d.role === 'pd' || d.role === 'sub_pd') && pt.group && /^ch\d+$/.test(pt.group)) return `${channelNo(pt.group)} ${sign}`
    if (d.role === 'pd' && /^main_/.test(pt.id)) return `akü girişi ${sign}`
    if ((d.role === 'pd' || d.role === 'terminator') && (pt.kind === 'can_h' || pt.kind === 'can_l')) return `CAN ${pt.kind === 'can_h' ? 'H' : 'L'}`
    if (d.role === 'junction' && /^\d+$/.test(pt.label)) return `${pt.label}. giriş`
    return pt.label
  }
  const portName = (r: PortRef) => `${nameOf(r[0])} ${pinOf(r)}`

  const zoneNames = new Map<string, string[]>()
  for (const z of p.zones ?? []) for (const id of nodesInZone(p, z.id)) zoneNames.set(id, [...zoneNames.get(id) ?? [], z.name])
  const zonesOf = (...ids: string[]) => {
    const found = [...new Set(ids.flatMap(id => zoneNames.get(id) ?? []))]
    return found.length ? found : undefined
  }
  const nets = buildNets(p)
  const feeds = traceFeeds(p, nets)
  const feedOf = (w: Wire) => feeds.find(f => f.wireIds.includes(w.id))
  const netKinds = (w: Wire) => new Set([...nets.ports(nets.of(w.from)), ...nets.ports(nets.of(w.to))].map(r => port(r)?.kind))

  const end = (r: PortRef): GuideEnd => {
    const n = node(r[0])!
    const f = terminalFact(n.device, r[1])
    // A WAGO names its real model (221-412, 221-613 ...) instead of the family.
    const model = catalog[n.device]?.role === 'junction' ? /221-\d+/.exec(catalog[n.device]!.name)?.[0] : undefined
    return { label: portName(r), terminal: model ? f.terminal.replace(/221-[46]xx/, model) : f.terminal, stripMm: f.stripMm, note: f.note, src: f.src }
  }
  const lengthCm = (w: Wire) => {
    const [na, nc] = [node(w.from[0]), node(w.to[0])]
    if (!na || !nc) return undefined
    const at = (n: ProjectNode, id: string): [number, number] => { const q = portPosition(n, def(n.id)!, id); return [q.x, q.y] }
    const pts = [at(na, w.from[1]), ...w.waypoints, at(nc, w.to[1])]
    let cells = 0
    for (let i = 1; i < pts.length; i++) cells += Math.abs(pts[i]![0] - pts[i - 1]![0]) + Math.abs(pts[i]![1] - pts[i - 1]![1])
    return Math.max(1, Math.round(cells * CELL_MM / 10))
  }

  // Wires whose two ends are listed the other way round (source first, bus order first).
  const flipped = new Set<string>()
  // Hops from the source of each feed along its own wires: the end nearer the source comes first.
  const hops = new Map<string, Map<string, number>>()
  for (const f of feeds) {
    const dist = new Map([[f.sourceNodeId, 0]])
    for (let grew = true; grew;) {
      grew = false
      for (const w of p.wires.filter(x => f.wireIds.includes(x.id))) {
        const [a, b] = [dist.get(w.from[0]), dist.get(w.to[0])]
        if (a !== undefined && b === undefined) { dist.set(w.to[0], a + 1); grew = true } else if (b !== undefined && a === undefined) { dist.set(w.from[0], b + 1); grew = true }
      }
    }
    for (const id of f.wireIds) hops.set(id, dist)
  }
  for (const w of p.wires) {
    const d = hops.get(w.id)
    const rank = (r: PortRef) => d?.get(r[0]) ?? ROLE_RANK[roleOf(r) ?? 'junction'] ?? 9
    if (rank(w.to) < rank(w.from)) flipped.add(w.id)
  }

  const cableOf = (w: Wire): GuideWire['cable'] =>
    [w.from, w.to].some(r => r[1] === 'usb') ? 'usb' : [w.from, w.to].some(r => port(r)?.kind === 'ethernet') ? 'ethernet' : undefined
  const wireItem = (stepId: string, w: Wire): GuideItem => {
    const colorName = WIRE_COLORS.find(c => c.id === w.color)?.name ?? w.color
    const [a, b] = flipped.has(w.id) ? [w.to, w.from] : [w.from, w.to]
    const from = end(a), to = end(b)
    return {
      id: `${stepId}:${w.id}`,
      wireId: w.id,
      text: `${from.label} → ${to.label}`,
      wire: { color: w.color, colorName, awg: w.awg, mm2: MM2[w.awg] ?? 0, lengthCm: lengthCm(w), cable: cableOf(w), from, to },
      zones: zonesOf(w.from[0], w.to[0]),
    }
  }
  const textItem = (stepId: string, key: string, text: string, ...ids: string[]): GuideItem => ({ id: `${stepId}:${key}`, text, zones: zonesOf(...ids) })

  // Each wire lands in exactly one step, first matching rule wins.
  const isMain = (w: Wire) => [w.from, w.to].some(r => roleOf(r) === 'battery' || roleOf(r) === 'main_breaker' || (roleOf(r) === 'pd' && /^main_/.test(r[1])))
  const stepOfWire = (w: Wire): string => {
    if (isMain(w)) return 'main'
    const kinds = netKinds(w)
    if (kinds.has('motor_phase')) return 'motors'
    if (kinds.has('can_h') || kinds.has('can_l')) return 'can'
    if (cableOf(w)) return 'net'
    const f = feedOf(w)
    if (f) {
      const src = def(f.sourceNodeId)?.role
      if (src === 'regulator' || src === 'sub_pd') return 'regulators'
      return f.loadNodeIds.some(id => ['controller', 'radio'].includes(def(id)?.role ?? '')) ? 'rio' : 'branches'
    }
    if ([w.from, w.to].some(r => roleOf(r) === 'rsl')) return 'rio'
    if ([w.from, w.to].some(r => ['pd', 'sub_pd', 'regulator'].includes(roleOf(r) ?? ''))) return 'branches'
    return 'io'
  }
  const byStep = new Map<string, Wire[]>()
  for (const w of p.wires) byStep.set(stepOfWire(w), [...(byStep.get(stepOfWire(w)) ?? []), w])

  // Power wires: channel by channel, then load by load, positive before negative, nearest the source first.
  const powerKey = (w: Wire): number[] => {
    const f = feedOf(w)
    if (!f) return [1000, /rsl_s/.test(w.from[1] + w.to[1]) ? 0 : /rsl_gnd/.test(w.from[1] + w.to[1]) ? 1 : 2, 0, 0]
    const d = hops.get(w.id)!
    const [near, far] = (d.get(w.from[0]) ?? 0) <= (d.get(w.to[0]) ?? 0) ? [w.from[0], w.to[0]] : [w.to[0], w.from[0]]
    const group = /^ch\d+$/.test(f.slot.group) ? Number(f.slot.group.slice(2)) : VRM_ORDER.indexOf(f.slot.group)
    // The load behind the far end, looking through splices.
    const seen = new Set([f.sourceNodeId, near, far])
    const todo = [far]
    let load = Infinity
    for (let cur = todo.pop(); cur !== undefined; cur = todo.pop()) {
      if (f.loadNodeIds.includes(cur)) load = Math.min(load, p.nodes.findIndex(n => n.id === cur))
      for (const x of p.wires) {
        if (!f.wireIds.includes(x.id)) continue
        const other = x.from[0] === cur ? x.to[0] : x.to[0] === cur ? x.from[0] : undefined
        if (other && !seen.has(other)) { seen.add(other); todo.push(other) }
      }
    }
    const neg = nets.ports(nets.of(w.from)).some(r => port(r)?.kind === 'power_neg') ? 1 : 0
    return [group, load === Infinity ? 0 : load, neg, d.get(near) ?? 0]
  }
  const byPower = (a: Wire, b: Wire) => {
    const [x, y] = [powerKey(a), powerKey(b)]
    const i = x.findIndex((v, k) => v !== y[k])
    return i < 0 ? 0 : x[i]! - y[i]!
  }
  const wiresOf = (id: string, sort?: (a: Wire, b: Wire) => number) => [...(byStep.get(id) ?? [])].sort(sort)

  // CAN wires per bus in true order: walk outwards from the roboRIO and from each CANivore, listing every wire
  // from the part it leaves to the part it reaches.
  interface Bus { root: string; wires: Wire[]; nodes: string[] }
  const canBuses = (): Bus[] => {
    const rest = new Set(wiresOf('can'))
    const roots = [...p.nodes.filter(n => roleOf(n.id) === 'controller'), ...p.nodes.filter(n => roleOf(n.id) === 'can_bridge')]
      .filter(n => [...rest].some(w => w.from[0] === n.id || w.to[0] === n.id)).map(n => n.id)
    const buses: Bus[] = roots.map((root) => {
      const bus: Bus = { root, wires: [], nodes: [] }
      const queue = [root]
      const seen = new Set<string>()
      while (queue.length) {
        const id = queue.shift()!
        if (seen.has(id)) continue
        seen.add(id)
        bus.nodes.push(id)
        const mine = [...rest].filter(w => w.from[0] === id || w.to[0] === id)
          .sort((a, b) => Number(/can_l/.test(a.from[1] + a.to[1])) - Number(/can_l/.test(b.from[1] + b.to[1])))
        for (const w of mine) {
          rest.delete(w)
          bus.wires.push(w)
          if (w.from[0] === id) flipped.delete(w.id); else flipped.add(w.id)
          queue.push(w.from[0] === id ? w.to[0] : w.from[0])
        }
      }
      return bus
    })
    if (!buses.length) buses.push({ root: '', wires: [], nodes: [] })
    buses[0]!.wires.push(...rest)
    return buses
  }

  const steps: GuideStep[] = []
  const add = (id: string, title: string, items: GuideItem[], intro?: string, extraNodes: string[] = []) => {
    if (!items.length) return
    const wires = items.flatMap(i => (i.wireId ? [p.wires.find(w => w.id === i.wireId)!] : []))
    steps.push({
      id, title, intro, items,
      nodeIds: [...new Set([...extraNodes, ...wires.flatMap(w => [w.from[0], w.to[0]])])],
      wireIds: wires.map(w => w.id),
    })
  }
  const wireItems = (id: string, ws: Wire[]) => ws.map(w => wireItem(id, w))
  const nodesWhere = (f: (d: DeviceDef) => boolean) => p.nodes.filter(n => { const d = catalog[n.device]; return !!d && f(d) })

  const mountText = (n: ProjectNode) => {
    const z = zonesOf(n.id) ? ` (${zonesOf(n.id)!.join(', ')} alanı)` : ''
    const role = roleOf(n.id)
    if (role === 'terminator') return `${nameOf(n.id)}: hazır tut; CAN zincirinin son cihazına takılacak${z}.`
    if (role === 'junction') return `${nameOf(n.id)}: kablolar bağlandıktan sonra şasiye sabitle ya da bantla${z}.`
    return `${nameOf(n.id)}: şasiye sabitle${z}.`
  }
  add('mount', 'Parçaları yerleştir ve güvenliğe geç', [
    textItem('mount', 'battery-off', 'Akü robota bağlı değil (SB50 konnektörü ayrık).'),
    textItem('mount', 'breaker-off', 'Ana şalter KAPALI konumda.'),
    ...p.nodes.map(n => ({ ...textItem('mount', n.id, mountText(n)), zones: undefined })),
  ], 'Kabloya başlamadan önce tüm parçaları yerlerine vidala; kablolama sırasında akü bağlanmaz. Kablo boyları tuvaldeki mesafeden hesaplanan yaklaşık değerlerdir (servis payı yok): kesmeden önce şasi üzerinde ölç.', p.nodes.map(n => n.id))

  add('main', 'Akü, ana şalter ve dağıtım kartı girişi', wireItems('main', wiresOf('main')),
    'Akü + ucu önce ana şaltere (BATT), şalterin AUX ucu dağıtım kartının + girişine; akü − ucu doğrudan dağıtım kartının − girişine gider. En az 6 AWG (R609).')

  const pdNodes = nodesWhere(d => d.role === 'pd' || d.role === 'sub_pd').sort((a, b) => Number(roleOf(b.id) === 'pd') - Number(roleOf(a.id) === 'pd'))
  add('fuses', 'Sigorta ve şalterleri tak', pdNodes.flatMap((n) => {
    const slots = catalog[n.device]!.slots ?? []
    return Object.entries(n.slots ?? {}).flatMap(([slotId, amps]) => {
      const slot = slots.find(s => s.id === slotId)
      if (!slot) return []
      return [textItem('fuses', `${n.id}:${slotId}`,
        `${nameOf(n.id)} ${channelNo(slot.group)}: ${amps} A ${slot.type === 'ato' ? 'şalter (ATO)' : 'sigorta (ATM)'} tak. R622: bu kanalda en az ${minAwgFor(slot.type, amps)} AWG kablo kullan.`, n.id)]
    })
  }), 'Her kanalın sigortasını takmadan önce kablo kalınlığını bu değere göre seç (R622).', pdNodes.map(n => n.id))

  add('branches', 'Güç kolları: dağıtım kartı kanalından cihaza', wireItems('branches', wiresOf('branches', byPower)),
    'Her kanalda önce + (kırmızı) sonra − (siyah) kabloyu bağla; kanalın çiftini ayrı bir kanala karıştırma.')

  add('motors', 'Motor faz kabloları', wireItems('motors', wiresOf('motors')),
    'A, B, C fazlarını motor ile sürücü arasında aynı sırayla bağla; sıra karışırsa motor ters döner.')

  const vrms = nodesWhere(d => d.role === 'regulator' || d.role === 'sub_pd')
  const hasVrm = vrms.some(n => roleOf(n.id) === 'regulator'), hasMpm = vrms.some(n => roleOf(n.id) === 'sub_pd')
  add('regulators', hasVrm && hasMpm ? 'VRM ve MPM çıkışları' : hasMpm ? 'MPM çıkışları' : 'VRM çıkışları',
    wireItems('regulators', wiresOf('regulators', byPower)),
    `${vrms.map(n => nameOf(n.id)).join(', ')} girişi "Güç kolları" adımında bağlandı; çıkışlara yalnız aşağıdaki cihazları bağla.`, vrms.map(n => n.id))

  add('rio', 'roboRIO, radyo ve RSL gücü', wireItems('rio', wiresOf('rio', byPower)),
    'roboRIO 10 A, radyo 10 A kanaldan beslenir. RSL: roboRIO RSL portunun S ucu Lb\'ye, GND ucu N\'ye gider; La ile Lb arasına kısa bir köprü tak.')

  add('net', 'Ethernet ve USB kabloları', wireItems('net', wiresOf('net')),
    'Hazır kablolardır: soyma ve sıkma yok. roboRIO Ethernet\'i radyonun RIO portuna doğrudan gider.')

  const buses = canBuses()
  const canNodes = new Set(buses.flatMap(b => b.nodes))
  const termOf = (n: ProjectNode) => catalog[n.device]?.canTermination === 'fixed' || (catalog[n.device]?.canTermination === 'switch' && n.termination === true)
  const canBusStep = (b: Bus, first: boolean) => {
    const id = first ? 'can' : `can:${b.root}`
    const rootNode = node(b.root)
    const isRio = roleOf(b.root) === 'controller'
    const onBus = b.nodes.map(node).filter((n): n is ProjectNode => !!n)
    const peerOf = (term: ProjectNode) => {
      const w = b.wires.find(x => x.from[0] === term.id || x.to[0] === term.id)
      const other = w && (w.from[0] === term.id ? w.to[0] : w.from[0])
      return other ? nameOf(other) : undefined
    }
    const ends = onBus.filter(n => n.id !== b.root && roleOf(n.id) !== 'junction' && termOf(n))
      .map(n => roleOf(n.id) === 'terminator' ? `${nameOf(n.id)} (120 Ω)` : `${nameOf(n.id)} TERM anahtarı`)
    const bridge = isRio ? '' : ' USB ile roboRIO\'ya bağlıdır; bu hat roboRIO hattından ayrıdır.'
    const rootEnd = isRio ? `${nameOf(b.root)} bu ucu kendisi sonlandırır` : `${nameOf(b.root)} bu ucu yazılımla sonlandırır (varsayılan açık)`
    const intro = `Başlangıç: ${rootNode ? nameOf(b.root) : 'roboRIO'}.${bridge} Son cihaza doğru bağla: sarı = CANH, yeşil = CANL, 22 AWG bükümlü çift. `
      + (rootNode ? `Sonlandırma: ${rootEnd}; öbür uç: ${ends.length ? ends.join(' ve ') : 'sonlandırma direnci takılmalı'}.` : 'Son cihazda sonlandırma olmalı.')
    const switches = onBus.filter(n => catalog[n.device]?.canTermination === 'switch').map((n) => {
      const isRoot = n.id === b.root
      if (n.termination) return textItem(id, `term:${n.id}`, isRoot
        ? `${nameOf(n.id)} sonlandırması açık kalsın (yazılımla seçilir, varsayılan açık): hattın bu ucu burası.`
        : `${nameOf(n.id)} sonlandırma (TERM) anahtarını AÇ: zincirin sonu burası.`, n.id)
      return textItem(id, `term:${n.id}`, isRoot
        ? `${nameOf(n.id)} sonlandırmasını yazılımla AÇ: hattın bu ucunda sonlandırma gerekir.`
        : `${nameOf(n.id)} sonlandırma (TERM) anahtarı KAPALI kalsın: zincirin ortasında.`, n.id)
    })
    const terms = onBus.filter(n => roleOf(n.id) === 'terminator').map(n => textItem(id, `term:${n.id}`,
      `${nameOf(n.id)} (120 Ω): zincirin son cihazı ${peerOf(n) ?? 'son cihaz'} olmalı; H ucunu CANH, L ucunu CANL hattına bağla.`, n.id))
    const ids = [...onBus, ...(first ? p.nodes.filter(n => !canNodes.has(n.id)) : [])].filter(n => n.canId !== undefined)
      .map(n => textItem(id, `id:${n.id}`, `${nameOf(n.id)}: CAN ID ${n.canId} olarak ata.`, n.id))
    add(id, buses.length > 1 ? `CAN zinciri: ${rootNode ? nameOf(b.root) : 'roboRIO'}` : 'CAN zinciri',
      [...wireItems(id, b.wires), ...switches, ...terms, ...ids], intro, onBus.filter(n => termOf(n) || roleOf(n.id) === 'terminator').map(n => n.id))
  }
  buses.forEach((b, i) => canBusStep(b, i === 0))

  add('io', 'Sensör kabloları', wireItems('io', wiresOf('io')),
    'Sensörün S (sinyal), 5V ve GND kablolarını roboRIO DIO başlığında aynı numaralı pinlere bağla; sinyal kablolarını motor kablolarından uzak ilerlet.')

  add('final', 'Güç vermeden önce son kontroller', [
    textItem('final', 'tug', 'Her kabloyu hafifçe çek (çekme testi): hiçbir uç yerinden çıkmamalı.'),
    textItem('final', 'bare', 'Çıplak bakır görünmesin; soyulan kısım terminalin içine tam girsin.'),
    textItem('final', 'polarity', 'Kutupları kontrol et: kırmızı +, siyah −; hiçbir kablo ters girmemiş olsun.'),
    textItem('final', 'validate', 'Simülatörde "Doğrula" düğmesine bas ve bulguları gider.'),
    textItem('final', 'power', 'Aküyü bağla, ana şalteri aç ve cihaz LED\'lerini kontrol et.'),
  ])
  return steps
}

/** Sources actually quoted by the steps, plus the R622 manual when a fuse step exists. */
export function usedSources(steps: GuideStep[]): GuideSource[] {
  const ids = new Set<string>(['wpilib-practices'])
  for (const s of steps) {
    if (s.id === 'fuses') ids.add('frc-manual')
    for (const i of s.items) for (const e of [i.wire?.from, i.wire?.to]) if (e?.src) ids.add(e.src)
  }
  return GUIDE_SOURCES.filter(s => ids.has(s.id))
}

export const stripText = (e: GuideEnd) => e.stripMm !== undefined ? `${String(e.stripMm).replace('.', ',')} mm soy`
  : /hazır/.test(e.note ?? '') ? 'soyma yok' : e.note?.includes(UNVERIFIED) ? UNVERIFIED : NO_LENGTH

/** "terminal — strip length (extra note)" for one wire end. */
export function endLine(e: GuideEnd): string {
  const extra = (e.note ?? '').replaceAll(NO_LENGTH, '').replaceAll(UNVERIFIED, '').replaceAll(READY, '').replace(/^[;\s]+|[;\s]+$/g, '')
  return `${e.terminal} — ${stripText(e)}${extra ? ` (${extra})` : ''}`
}

const fmt = (n: number) => String(n).replace('.', ',')

/** "Kırmızı, 12 AWG (3,31 mm²), yaklaşık 23 cm" for a wire; ready-made Ethernet and USB cables have no colour or gauge. */
export function wireLine(w: GuideWire): string {
  const len = w.lengthCm ? `yaklaşık ${w.lengthCm} cm` : ''
  if (w.cable) return [w.cable === 'usb' ? 'USB kablosu (hazır)' : 'Ethernet kablosu (hazır)', len].filter(Boolean).join(', ')
  return `${w.colorName}, ${w.awg} AWG (${fmt(w.mm2)} mm²)${len ? `, ${len}` : ''}`
}

/** The guide as Markdown, ticked items marked with [x]. */
export function guideMarkdown(name: string, steps: GuideStep[], done: ReadonlySet<string> = new Set()): string {
  const out = [`# ${name} — kurulum rehberi`, '']
  steps.forEach((s, i) => {
    out.push(`## ${i + 1}. ${s.title}`, '')
    if (s.intro) out.push(s.intro, '')
    for (const it of s.items) {
      out.push(`- [${done.has(it.id) ? 'x' : ' '}] ${it.zones?.length ? `[${it.zones.join(', ')}] ` : ''}${it.text}`)
      const w = it.wire
      if (w) {
        out.push(`  - ${wireLine(w)}`)
        for (const e of [w.from, w.to]) out.push(`  - ${e.label}: ${endLine(e)}`)
      }
    }
    out.push('')
  })
  const src = usedSources(steps)
  if (src.length && steps[0]?.id !== 'empty') out.push('## Kaynaklar', '', ...src.map(s => `- ${s.title}: ${s.url}`), '')
  return out.join('\n')
}
