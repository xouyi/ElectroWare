// Build guide: turns a project into ordered, short Turkish assembly steps with what to do at each wire end.
// Strip lengths and terminal facts (every number below comes from a vendor page, none is estimated):
//   REV PDH wiring + specs   https://docs.revrobotics.com/ion-control/pdh/gs/wiring  (high-current ~0.5" 12 mm, low-current and CAN ~0.35" 8 mm, battery input ~0.75" 20 mm)
//                            https://docs.revrobotics.com/ion-control/pdh/specs
//   REV MPM specs            https://docs.revrobotics.com/ion-control/mpm/specs  (input 0.5" typ, output latching 0.33" typ)
//   WAGO 221 product pages  https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-412
//                            (221-412/413/415 and 221-2411: strip 11 mm, 0.2-4 mm2; 221-612/613: strip 12-14 mm, 0.5-6 mm2; WAGO lists no AWG)
//   CTRE VRM User's Guide    https://web.archive.org/web/20240907055558/https://store.ctr-electronics.com/content/user-manual/VRM%20User%27s%20Guide.pdf
//                            (CTRE's own guide, archived: Weidmuller, 24-16 AWG, strip ~0.375")
//   CTRE Pigeon 2.0 / CANCoder / CANivore  v6.docs.ctr-electronics.com hardware pages and the archived CTRE user guides (see GUIDE_SOURCES)
//   REV SPARK MAX / SPARK Flex / NEO / NEO 550 / NEO Vortex / Through Bore Encoder / CAN terminator  docs.revrobotics.com pages (see GUIDE_SOURCES)
//   Brainboxes SW-005        https://www.brainboxes.com/files/catalog/product/SW/SW-005/documents/SW-005-datasheet.pdf (3-way 5.08 mm screw terminal, #26-#16 AWG, no strip length)
//   Anderson SB50 datasheet  https://www.andersonpower.com/en-in/resource-center/sb50-datasheet/ (wire contacts 16-6 AWG, no strip length)
//   Limelight 4              https://docs.limelightvision.io/docs/docs-limelight/getting-started/limelight-4 (Weidmuller input, 18-20 AWG, no strip length)
//   Vivid-Hosting VH-109     https://frc-radio.vivid-hosting.net/overview/wiring-your-radio (12V Weidmuller input; gauge and strip length not published)
//   WPILib robot wiring      https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html
//                            (roboRIO power 5/16" 8 mm, roboRIO CAN 5/16" 8 mm, SPARK MAX power 1/2" 12 mm, breaker studs 7/16" wrench)
//   WCP Kraken X60 wiring    https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity
//   FRC 2026 manual R622     https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm
// Where no source gives a strip length the row has no `stripMm` and the guide says nothing about it; never add a number
// without a page behind it.
import { catalog } from './catalog'
import type { DeviceDef, PortDef } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { minAwgFor } from './engine/rules/power'
import type { PortRef, Project, ProjectNode, Wire } from './project'
import { formatLength } from './units'
import type { LengthUnit } from './units'
import { nodesInZone } from './project'
import { WIRE_COLORS } from './wire'

export interface GuideSource { id: string; title: string; url: string }
export const GUIDE_SOURCES: GuideSource[] = [
  { id: 'rev-pdh-wiring', title: 'REV PDH: kablolama (WAGO kol/düğme soyma uzunlukları)', url: 'https://docs.revrobotics.com/ion-control/pdh/gs/wiring' },
  { id: 'rev-mpm-specs', title: 'REV MPM: teknik özellikler', url: 'https://docs.revrobotics.com/ion-control/mpm/specs' },
  { id: 'wago-221-4', title: 'WAGO 221-412 ürün sayfası (soyma 11 mm)', url: 'https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-412' },
  { id: 'wago-221-2411', title: 'WAGO 221-2411 ürün sayfası (soyma 11 mm)', url: 'https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-2411' },
  { id: 'wago-221-6', title: 'WAGO 221-612 ürün sayfası (soyma 12-14 mm)', url: 'https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-612' },
  { id: 'wpilib-wiring', title: 'WPILib: FRC robot kablolamasına giriş (roboRIO güç ve CAN soyma uzunlukları, ana şalter)', url: 'https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html' },
  { id: 'ctre-vrm', title: 'CTRE VRM kullanım kılavuzu (Weidmüller, 24-16 AWG, soyma ~3/8 in; CTRE sayfası kapalı, arşiv kopyası)', url: 'https://web.archive.org/web/20240907055558/https://store.ctr-electronics.com/content/user-manual/VRM%20User%27s%20Guide.pdf' },
  { id: 'ctre-pigeon2', title: 'CTRE Pigeon 2.0 kullanım kılavuzu (hazır uçlar, 3 pinli 0,1 in CAN konnektörü; arşiv kopyası)', url: 'https://web.archive.org/web/20221117171222/https://store.ctr-electronics.com/content/user-manual/Pigeon2%20User\'s%20Guide.pdf' },
  { id: 'rev-tbe', title: 'REV Through Bore Encoder: JST-PH 6 pin ve kutudaki kablolar', url: 'https://docs.revrobotics.com/rev-crossover-products/sensors/tbe/application-examples' },
  { id: 'rev-spark-flex-control', title: 'REV SPARK Flex: kontrol bağlantıları (26 AWG, 1x3 0,1 in konnektör)', url: 'https://docs.revrobotics.com/brushless/spark-flex/spark-flex-feature-description/control-connections' },
  { id: 'rev-neo-vortex', title: 'REV NEO Vortex: motor kablosu yok, SPARK Flex\'e yuvalanır', url: 'https://docs.revrobotics.com/brushless/neo/vortex' },
  { id: 'rev-can-terminator', title: 'REV CAN sonlandırıcı paketi (22 AWG, 3 pinli Dupont uç)', url: 'https://docs.revrobotics.com/ion-control/accessories/can-terminator-pack' },
  { id: 'brainboxes-sw005', title: 'Brainboxes SW-005 veri sayfası (3 yollu vidalı terminal, #26-#16 AWG)', url: 'https://www.brainboxes.com/files/catalog/product/SW/SW-005/documents/SW-005-datasheet.pdf' },
  { id: 'anderson-sb50', title: 'Anderson Power SB50 veri sayfası (kontaklar 16-6 AWG)', url: 'https://www.andersonpower.com/en-in/resource-center/sb50-datasheet/' },
  { id: 'wpilib-dio', title: 'WPILib: roboRIO DIO (her port S, V, GND olmak üzere 3 pin)', url: 'https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html' },
  { id: 'wcp-kraken', title: 'WCP Kraken X60 kablolama (vida ölçüleri, 10 AWG güç kabloları)', url: 'https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity' },
  { id: 'wpilib-practices', title: 'WPILib: kablolama en iyi uygulamalar (bağlantıları çekerek kontrol)', url: 'https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-best-practices.html' },
  { id: 'frc-manual', title: 'FRC 2026 oyun kılavuzu, R622 (sigorta değerine göre en ince kablo)', url: 'https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm' },
]

export interface GuideEnd {
  /** "Parça Pin", with the full printed pin label. */
  label: string
  /** The part and pin this end sits on (the canvas rings it). */
  ref?: PortRef
  /** Kind of part the end sits on ("REV PDH", "Kraken X60"), for "<part> ucu". */
  part: string
  stripMm?: number
  /** The source's own inch figure for the strip length, when it gives one. */
  stripIn?: number
  /** One short thing to do at this end ("kolu kaldır-tak"). */
  act?: string
  /** GUIDE_SOURCES id of the strip length or the action. */
  src?: string
}

export interface GuideWire {
  color: string
  colorName: string
  awg: number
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
  /** The parts a text item is about (a wire item uses its wire's end parts). */
  nodeIds?: string[]
}

export interface GuideStep {
  id: string
  title: string
  intro?: string
  items: GuideItem[]
  nodeIds: string[]
  wireIds: string[]
}

interface Fact { stripMm?: number; stripIn?: number; act?: string; src?: string }
interface Row extends Fact { dev: RegExp; port?: RegExp }

const LEVER = 'kolu kaldır-tak'
const PUSH = 'düğmeye bas-tak'
const RING = 'halka terminal, vidayı sık'
const PLUG = 'fişi tak'

/**
 * First matching row wins: device id + port id pattern -> strip length and the one thing to do there. An end with no
 * row (a ready-made cable, leads fixed to the part, nothing published) gets no line at all.
 */
const FACTS: Row[] = [
  { dev: /^pdh$/, port: /^ch(0\d|1\d)_/, stripMm: 12, stripIn: 0.5, act: LEVER, src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^(ch2\d_|can_)/, stripMm: 8, stripIn: 0.35, act: PUSH, src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^main_/, stripMm: 20, stripIn: 0.75, act: LEVER, src: 'rev-pdh-wiring' },
  { dev: /^mpm$/, port: /^(pos|neg)$/, stripMm: 12, stripIn: 0.5, src: 'rev-mpm-specs' },
  { dev: /^mpm$/, stripMm: 8, stripIn: 0.33, act: LEVER, src: 'rev-mpm-specs' },
  { dev: /^wago_221_6/, stripMm: 12, act: LEVER, src: 'wago-221-6' },
  { dev: /^wago_221_2411$/, stripMm: 11, act: LEVER, src: 'wago-221-2411' },
  { dev: /^wago/, stripMm: 11, act: LEVER, src: 'wago-221-4' },
  { dev: /^vrm$/, stripMm: 9.5, stripIn: 0.375, act: PUSH, src: 'ctre-vrm' },
  { dev: /^roborio$/, port: /^(pos|neg)$/, stripMm: 8, stripIn: 0.31, act: 'V = +, C = −; vidayı sık', src: 'wpilib-wiring' },
  { dev: /^roborio$/, port: /^can_/, stripMm: 8, stripIn: 0.31, act: PUSH, src: 'wpilib-wiring' },
  { dev: /^roborio$/, port: /^dio/, act: '3 pinli fişi tak', src: 'wpilib-dio' },
  { dev: /^network_switch$/, port: /^(pos|neg)$/, act: 'vidayı sık', src: 'brainboxes-sw005' },
  { dev: /^kraken_/, act: RING, src: 'wcp-kraken' },
  { dev: /^spark_max$/, port: /^can_/, act: PLUG, src: 'wpilib-wiring' },
  { dev: /^spark_flex$/, port: /^can_/, act: PLUG, src: 'rev-spark-flex-control' },
  { dev: /^spark_flex$/, port: /^[abc]$/, act: 'Vortex\'e yuvala', src: 'rev-neo-vortex' },
  { dev: /^battery$/, act: 'SB50 kontağını krimple', src: 'anderson-sb50' },
  { dev: /^main_breaker$/, act: 'halka terminal, somunu sık', src: 'wpilib-wiring' },
  { dev: /^can_terminator$/, act: PLUG, src: 'rev-can-terminator' },
  { dev: /^neo_vortex$/, act: 'SPARK Flex\'e yuvala', src: 'rev-neo-vortex' },
  { dev: /^through_bore_encoder$/, act: 'JST-PH fişi tak', src: 'rev-tbe' },
  { dev: /^pigeon2$/, port: /^can_/, act: PLUG, src: 'ctre-pigeon2' },
]

/** Strip length and action for one pin; empty when no source gives anything to do there. */
export function terminalFact(deviceId: string, portId: string): Fact {
  const row = FACTS.find(r => r.dev.test(deviceId) && (!r.port || r.port.test(portId)))
  if (!row) return {}
  const { dev: _d, port: _p, ...fact } = row
  return fact
}

const channelNo = (g: string) => `${Number(g.replace(/\D/g, ''))}. kanal`
// VRM output groups in the order the guide lists them.
const VRM_ORDER = ['out_12v_2a', 'out_12v_500ma', 'out_5v_2a', 'out_5v_500ma']
// Which end of a wire comes first when no power source or bus order says so (battery -> breaker -> PD -> ... -> loads).
const ROLE_RANK: Partial<Record<NonNullable<DeviceDef['role']>, number>> = {
  battery: 0, main_breaker: 1, pd: 2, sub_pd: 3, regulator: 3, controller: 4, radio: 5, motor_controller: 6, motor: 7,
}

export function buildGuide(p: Project): GuideStep[] {
  if (!p.nodes.length) {
    return [{ id: 'empty', title: 'Önce parçaları yerleştir', intro: 'Parçaları yerleştirip kabloları çiz; rehber onlardan kendiliğinden oluşur.', items: [], nodeIds: [], wireIds: [] }]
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
    const d = def(r[0])!
    const part = d.role === 'junction' ? 'WAGO' : d.shortName ?? d.name.replace(/\s*\(.*\)$/, '')
    return { label: portName(r), ref: r, part, ...terminalFact(d.id, r[1]) }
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
      wire: { color: w.color, colorName, awg: w.awg, cable: cableOf(w), from, to },
      zones: zonesOf(w.from[0], w.to[0]),
    }
  }
  const ofRole = (role: NonNullable<DeviceDef['role']>) => p.nodes.filter(n => roleOf(n.id) === role).map(n => n.id)
  const textItem = (stepId: string, key: string, text: string, ...ids: string[]): GuideItem => ({ id: `${stepId}:${key}`, text, zones: zonesOf(...ids), nodeIds: ids.length ? ids : undefined })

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

  // One item per zone (a part in two zones goes with the first), the rest in one item; the names are cut to fit a line.
  const listed = (head: string, ids: string[]) => {
    let names = ids.map(nameOf)
    let more = 0
    const tail = (n: number) => (n ? ` ve ${n} parça daha` : '')
    while (names.length > 1 && `${head}${names.join(', ')}${tail(more)}.`.length > 90) { names = names.slice(0, -1); more++ }
    return `${head}${names.join(', ')}${tail(more)}.`
  }
  const placed = new Set<string>()
  const zoneGroups = (p.zones ?? []).flatMap((z) => {
    const ids = nodesInZone(p, z.id).filter(id => !placed.has(id))
    ids.forEach(id => placed.add(id))
    return ids.length ? [{ ...textItem('mount', `zone:${z.id}`, listed(`${z.name || 'Alan'}: şasiye sabitle — `, ids), ...ids), zones: undefined }] : []
  })
  const rest = p.nodes.map(n => n.id).filter(id => !placed.has(id))
  add('mount', 'Parçaları yerleştir', [
    textItem('mount', 'battery-off', 'Akü robota bağlı değil (SB50 ayrık).', ...ofRole('battery')),
    textItem('mount', 'breaker-off', 'Ana şalter KAPALI.', ...ofRole('main_breaker')),
    ...zoneGroups,
    ...(rest.length ? [textItem('mount', 'rest', listed(zoneGroups.length ? 'Diğer parçaları şasiye sabitle: ' : 'Parçaları şasiye sabitle: ', rest), ...rest)] : []),
  ], 'Kabloya başlamadan önce bütün parçaları yerine vidala; CAN sonlandırıcı zincirin son cihazına takılır.', p.nodes.map(n => n.id))

  add('main', 'Akü, ana şalter ve dağıtım kartı girişi', wireItems('main', wiresOf('main')),
    'Akü + → şalter BATT, şalter AUX → PDH +, akü − → PDH −; hepsi en az 6 AWG.')

  const pdNodes = nodesWhere(d => d.role === 'pd' || d.role === 'sub_pd').sort((a, b) => Number(roleOf(b.id) === 'pd') - Number(roleOf(a.id) === 'pd'))
  add('fuses', 'Sigorta ve şalterleri tak', pdNodes.flatMap((n) => {
    const slots = catalog[n.device]!.slots ?? []
    return Object.entries(n.slots ?? {}).flatMap(([slotId, amps]) => {
      const slot = slots.find(s => s.id === slotId)
      if (!slot) return []
      return [textItem('fuses', `${n.id}:${slotId}`,
        `${nameOf(n.id)} ${channelNo(slot.group)}: ${amps} A ${slot.type === 'ato' ? 'şalter' : 'sigorta'} tak, kablo en az ${minAwgFor(slot.type, amps)} AWG.`, n.id)]
    })
  }), 'Her kanala yazılan sigortayı tak; o kanalın kablosu yazılan kalınlıktan ince olmasın.', pdNodes.map(n => n.id))

  add('branches', 'Güç kolları: dağıtım kartı kanalından cihaza', wireItems('branches', wiresOf('branches', byPower)),
    'Her kanalda önce kırmızı +, sonra aynı kanalın siyah − kablosunu bağla.')

  add('motors', 'Motor faz kabloları', wireItems('motors', wiresOf('motors')),
    'A, B, C fazlarını sürücüde ve motorda aynı sırayla bağla.')

  const vrms = nodesWhere(d => d.role === 'regulator' || d.role === 'sub_pd')
  const hasVrm = vrms.some(n => roleOf(n.id) === 'regulator'), hasMpm = vrms.some(n => roleOf(n.id) === 'sub_pd')
  add('regulators', hasVrm && hasMpm ? 'VRM ve MPM çıkışları' : hasMpm ? 'MPM çıkışları' : 'VRM çıkışları',
    wireItems('regulators', wiresOf('regulators', byPower)),
    `${vrms.map(n => nameOf(n.id)).join(', ')} çıkışlarına yalnız aşağıdaki cihazları bağla.`, vrms.map(n => n.id))

  add('rio', 'roboRIO, radyo ve RSL gücü', wireItems('rio', wiresOf('rio', byPower)),
    'roboRIO ve radyoyu 10 A kanallardan besle; RSL\'de La ile Lb arasına kısa bir köprü tak.')

  add('net', 'Ethernet ve USB kabloları', wireItems('net', wiresOf('net')),
    'Hazır kablolardır: soyma yok, yalnız tak.')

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
    const start = rootNode ? nameOf(b.root) : 'roboRIO'
    const intro = `${start}${isRio ? '' : ' (roboRIO hattından ayrı)'} ile başla, zincirin sonuna doğru bağla: sarı CANH, yeşil CANL.`
    const switches = onBus.filter(n => catalog[n.device]?.canTermination === 'switch').map((n) => {
      const isRoot = n.id === b.root
      if (n.termination) return textItem(id, `term:${n.id}`, isRoot
        ? `${nameOf(n.id)}: sonlandırma açık kalsın (hattın başı).`
        : `${nameOf(n.id)}: TERM anahtarını AÇ (zincirin sonu).`, n.id)
      return textItem(id, `term:${n.id}`, isRoot
        ? `${nameOf(n.id)}: sonlandırmayı yazılımla AÇ (hattın başı).`
        : `${nameOf(n.id)}: TERM anahtarı KAPALI kalsın (zincirin ortası).`, n.id)
    })
    const terms = onBus.filter(n => roleOf(n.id) === 'terminator').map(n => textItem(id, `term:${n.id}`,
      `${nameOf(n.id)}: ${peerOf(n) ?? 'son cihaz'} sonrasına tak (zincirin sonu, 120 Ω).`, n.id))
    const ids = [...onBus, ...(first ? p.nodes.filter(n => !canNodes.has(n.id)) : [])].filter(n => n.canId !== undefined)
      .map(n => textItem(id, `id:${n.id}`, `${nameOf(n.id)}: CAN ID ${n.canId} ata.`, n.id))
    add(id, buses.length > 1 ? `CAN zinciri: ${rootNode ? nameOf(b.root) : 'roboRIO'}` : 'CAN zinciri',
      [...wireItems(id, b.wires), ...switches, ...terms, ...ids], intro, onBus.filter(n => termOf(n) || roleOf(n.id) === 'terminator').map(n => n.id))
  }
  buses.forEach((b, i) => canBusStep(b, i === 0))

  add('io', 'Sensör kabloları', wireItems('io', wiresOf('io')),
    'Sensör kablolarını roboRIO DIO\'da aynı numaralı S, 5V ve GND pinlerine tak.')

  add('final', 'Güç vermeden önce son kontroller', [
    textItem('final', 'tug', 'Her kabloyu hafifçe çek; hiçbir uç çıkmasın.'),
    textItem('final', 'bare', 'Terminal dışında çıplak bakır kalmasın.'),
    textItem('final', 'polarity', 'Kutupları kontrol et: kırmızı +, siyah −.'),
    textItem('final', 'validate', '"Doğrula"ya bas ve bulguları gider.'),
    textItem('final', 'power', 'Aküyü bağla, şalteri aç, LED\'lere bak.', ...ofRole('battery'), ...ofRole('main_breaker')),
  ], 'Güç vermeden önce son bir tur.')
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

/** "12 mm soy, kolu kaldır-tak" for one end; undefined when there is nothing to do there. */
export function endText(e: GuideEnd, unit: LengthUnit = 'metric'): string | undefined {
  const strip = e.stripMm !== undefined ? `${formatLength(e.stripMm, unit, e.stripIn)} soy` : undefined
  return [strip, e.act].filter(Boolean).join(', ') || undefined
}

/** One line per end with something to do ("REV PDH ucu: 12 mm soy, kolu kaldır-tak"); one "İki uç" line when both say the same. */
export function endLines(w: GuideWire, unit: LengthUnit = 'metric'): string[] {
  const [a, b] = [endText(w.from, unit), endText(w.to, unit)]
  if (a && a === b && w.from.part === w.to.part) return [`İki uç: ${a}`]
  return [a && `${w.from.part} ucu: ${a}`, b && `${w.to.part} ucu: ${b}`].filter((x): x is string => !!x)
}

/**
 * End lines most wires of a step share (at least 3 and half of them: said once under the step intro, dropped from those
 * items) and each item's own remaining lines. Items whose end differs keep their own line.
 */
export function stepLines(step: GuideStep, unit: LengthUnit = 'metric'): { common: string[]; items: Map<string, string[]> } {
  const wires = step.items.filter(i => i.wire)
  const all = new Map(wires.map(i => [i.id, endLines(i.wire!, unit)]))
  const count = new Map<string, number>()
  for (const ls of all.values()) for (const l of new Set(ls)) count.set(l, (count.get(l) ?? 0) + 1)
  const common = [...count].filter(([, n]) => n >= 3 && n >= wires.length / 2).map(([l]) => l)
  return { common, items: new Map([...all].map(([id, ls]) => [id, ls.filter(l => !common.includes(l))])) }
}

/** "Kırmızı · 12 AWG"; ready-made Ethernet and USB cables have no colour or gauge. */
export function wireLine(w: GuideWire): string {
  if (w.cable) return w.cable === 'usb' ? 'Hazır USB kablosu' : 'Hazır Ethernet kablosu'
  return `${w.colorName} · ${w.awg} AWG`
}

/** The guide as Markdown, ticked items marked with [x]. */
export function guideMarkdown(name: string, steps: GuideStep[], done: ReadonlySet<string> = new Set(), unit: LengthUnit = 'metric'): string {
  const out = [`# ${name} — kurulum rehberi`, '', '_Electroware ile hazırlandı._', '']
  steps.forEach((s, i) => {
    out.push(`## ${i + 1}. ${s.title}`, '')
    const { common, items } = stepLines(s, unit)
    if (s.intro) out.push(s.intro, '')
    if (common.length) out.push(`Her kabloda — ${common.join('; ')}.`, '')
    for (const it of s.items) {
      out.push(`- [${done.has(it.id) ? 'x' : ' '}] ${it.zones?.length ? `[${it.zones.join(', ')}] ` : ''}${it.text}`)
      if (it.wire) out.push(`  - ${wireLine(it.wire)}`, ...(items.get(it.id) ?? []).map(l => `  - ${l}`))
    }
    out.push('')
  })
  const src = usedSources(steps)
  if (src.length && steps[0]?.id !== 'empty') out.push('## Kaynaklar', '', ...src.map(s => `- ${s.title}: ${s.url}`), '')
  return out.join('\n')
}
