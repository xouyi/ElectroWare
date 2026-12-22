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
  { dev: /^pdh$/, port: /^ch(0\d|1\d)_/, terminal: 'WAGO kollu terminal (yüksek akım)', stripMm: 12, note: '0,43-0,51 in aralığı; 24-8 AWG', src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^ch2\d_/, terminal: 'WAGO düğmeli/kollu terminal (düşük akım)', stripMm: 8, note: '0,31-0,37 in aralığı; 24-18 AWG', src: 'rev-pdh-wiring' },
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
  { dev: /^roborio$/, port: /^(usb|ethernet)$/, terminal: 'USB / Ethernet kablosu', note: READY },
  { dev: /^roborio$/, terminal: 'roboRIO DIO başlığı', note: NO_LENGTH },
  { dev: /^radio$/, port: /^(pos|neg)$/, terminal: 'Radyo 12V güç terminali', note: NO_LENGTH },
  { dev: /^radio$/, terminal: 'Ethernet kablosu', note: READY },
  { dev: /^rsl$/, terminal: 'RSL vidalı terminal', note: NO_LENGTH },
  { dev: /^kraken_/, port: /^(pos|neg)$/, terminal: 'Halka terminal, #6-32 vida (0,9 N·m)', note: 'güç kabloları hazır halka terminalli gelir; uzatırsan WAGO\'da 11 mm soy', src: 'wcp-kraken' },
  { dev: /^kraken_/, terminal: 'Halka terminal, #4-40 vida (0,6 N·m)', note: '22 AWG bükümlü CAN kabloları hazır halka terminalli gelir', src: 'wcp-kraken' },
  { dev: /^spark_max$/, port: /^(pos|neg)$/, terminal: 'SPARK MAX vidalı güç girişi', stripMm: 12, note: '1/2 in', src: 'wpilib-wiring' },
  { dev: /^spark_max$/, port: /^can_/, terminal: 'SPARK MAX CAN konnektörü', note: 'hazır kablo (tutma klipsli)', src: 'wpilib-wiring' },
  { dev: /^spark_max$/, terminal: 'SPARK MAX motor çıkışı (12 AWG)', note: NO_LENGTH, src: 'rev-spark-max' },
  { dev: /^spark_flex$/, terminal: 'SPARK Flex terminali', note: UNVERIFIED },
  { dev: /^battery$/, terminal: 'Anderson SB50 konnektörü', note: 'pozitif kabloya terminal lug takılır; ' + NO_LENGTH, src: 'wpilib-wiring' },
  { dev: /^main_breaker$/, terminal: 'Halka terminal, somunlu saplama (7/16 in anahtar)', note: NO_LENGTH, src: 'wpilib-wiring' },
  { dev: /^neo/, terminal: 'Motor kablosu', note: NO_LENGTH },
]

/** Terminal and strip length for one pin; falls back to "not verified" so a missing row never shows a number. */
export function terminalFact(deviceId: string, portId: string): Fact {
  const row = FACTS.find(r => r.dev.test(deviceId) && (!r.port || r.port.test(portId)))
  return row ? { terminal: row.terminal, stripMm: row.stripMm, note: row.note, src: row.src } : { terminal: 'Bağlantı yeri', note: UNVERIFIED }
}

// Nominal conductor area per AWG (mm2).
const MM2: Record<number, number> = { 4: 21.2, 6: 13.3, 8: 8.37, 10: 5.26, 12: 3.31, 14: 2.08, 16: 1.31, 18: 0.82, 20: 0.52, 22: 0.33, 24: 0.205, 26: 0.13, 28: 0.081 }
const CELL_MM = 8

const nameOf = (n: ProjectNode) => n.label ?? catalog[n.device]?.name ?? n.id
const channelNo = (g: string) => `${Number(g.replace(/\D/g, ''))}. kanal`
const portNo = (id: string) => Number(/\d+/.exec(id)?.[0] ?? 0)

export function buildGuide(p: Project): GuideStep[] {
  if (!p.nodes.length) {
    return [{ id: 'empty', title: 'Önce parçaları yerleştirin', intro: 'Rehber, tuvaldeki parçalardan ve kablolardan üretilir. Parçaları yerleştirip kabloları çizin, sonra buraya dönün.', items: [], nodeIds: [], wireIds: [] }]
  }
  const node = (id: string) => p.nodes.find(n => n.id === id)
  const def = (id: string): DeviceDef | undefined => catalog[node(id)?.device ?? '']
  const port = (r: PortRef): PortDef | undefined => def(r[0])?.ports.find(x => x.id === r[1])
  const zoneNames = new Map<string, string[]>()
  for (const z of p.zones ?? []) for (const id of nodesInZone(p, z.id)) zoneNames.set(id, [...zoneNames.get(id) ?? [], z.name])
  const zonesOf = (...ids: string[]) => {
    const names = [...new Set(ids.flatMap(id => zoneNames.get(id) ?? []))]
    return names.length ? names : undefined
  }
  const nets = buildNets(p)
  const feeds = traceFeeds(p, nets)
  const feedOf = (w: Wire) => feeds.find(f => f.wireIds.includes(w.id))
  const netKinds = (w: Wire) => new Set([...nets.ports(nets.of(w.from)), ...nets.ports(nets.of(w.to))].map(r => port(r)?.kind))

  const end = (r: PortRef): GuideEnd => {
    const n = node(r[0])!
    const f = terminalFact(n.device, r[1])
    return { label: `${nameOf(n)} ${port(r)?.label ?? r[1]}`, terminal: f.terminal, stripMm: f.stripMm, note: f.note, src: f.src }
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
  const wireItem = (stepId: string, w: Wire): GuideItem => {
    const colorName = WIRE_COLORS.find(c => c.id === w.color)?.name ?? w.color
    const from = end(w.from), to = end(w.to)
    return {
      id: `${stepId}:${w.id}`,
      wireId: w.id,
      text: `${from.label} → ${to.label}`,
      wire: { color: w.color, colorName, awg: w.awg, mm2: MM2[w.awg] ?? 0, lengthCm: lengthCm(w), from, to },
      zones: zonesOf(w.from[0], w.to[0]),
    }
  }
  const textItem = (stepId: string, key: string, text: string): GuideItem => ({ id: `${stepId}:${key}`, text })

  // Each wire lands in exactly one step, first matching rule wins.
  const roleOf = (r: PortRef) => def(r[0])?.role
  const isMain = (w: Wire) => [w.from, w.to].some(r => roleOf(r) === 'battery' || roleOf(r) === 'main_breaker' || (roleOf(r) === 'pd' && /^main_/.test(r[1])))
  const stepOfWire = (w: Wire): string => {
    if (isMain(w)) return 'main'
    const kinds = netKinds(w)
    if (kinds.has('motor_phase')) return 'motors'
    if (kinds.has('can_h') || kinds.has('can_l')) return 'can'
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
  const portOrder = (w: Wire) => portNo(w.from[1]) * 10 + (/neg$/.test(w.from[1]) ? 1 : 0)
  const wiresOf = (id: string, sort?: (a: Wire, b: Wire) => number) => [...(byStep.get(id) ?? [])].sort(sort)

  // CAN wires in bus order: walk from the roboRIO (or the CANivore) outwards.
  const canOrdered = (): Wire[] => {
    const rest = new Set(wiresOf('can'))
    const out: Wire[] = []
    const seen = new Set<string>()
    const start = p.nodes.find(n => def(n.id)?.role === 'controller') ?? p.nodes.find(n => def(n.id)?.role === 'can_bridge')
    const queue = start ? [start.id] : []
    while (queue.length) {
      const id = queue.shift()!
      if (seen.has(id)) continue
      seen.add(id)
      const mine = [...rest].filter(w => w.from[0] === id || w.to[0] === id)
        .sort((a, b) => Number(/can_l/.test(a.from[1] + a.to[1])) - Number(/can_l/.test(b.from[1] + b.to[1])))
      for (const w of mine) { rest.delete(w); out.push(w); queue.push(w.from[0] === id ? w.to[0] : w.from[0]) }
    }
    return [...out, ...rest]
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

  add('mount', 'Parçaları yerleştir ve güvenliğe geç', [
    textItem('mount', 'battery-off', 'Akü robota bağlı değil (SB50 konnektörü ayrık).'),
    textItem('mount', 'breaker-off', 'Ana şalter KAPALI konumda.'),
    ...p.nodes.map(n => ({ ...textItem('mount', n.id, `${nameOf(n)}: şasiye sabitle${zonesOf(n.id) ? ` (${zonesOf(n.id)!.join(', ')} alanı)` : ''}.`), zones: zonesOf(n.id) })),
  ], 'Kabloya başlamadan önce tüm parçaları yerlerine vidala; kablolama sırasında akü bağlanmaz.', p.nodes.map(n => n.id))

  add('main', 'Akü, ana şalter ve dağıtım kartı girişi', wireItems('main', wiresOf('main')),
    'Akü + ucu önce ana şaltere (BATT), şalterin AUX ucu dağıtım kartının + girişine; akü − ucu doğrudan dağıtım kartının − girişine gider. En az 6 AWG (R609).')

  const pdNodes = nodesWhere(d => d.role === 'pd' || d.role === 'sub_pd')
  add('fuses', 'Sigorta ve şalterleri tak', pdNodes.flatMap((n) => {
    const slots = catalog[n.device]!.slots ?? []
    return Object.entries(n.slots ?? {}).flatMap(([slotId, amps]) => {
      const slot = slots.find(s => s.id === slotId)
      if (!slot) return []
      return [textItem('fuses', `${n.id}:${slotId}`,
        `${nameOf(n)} ${channelNo(slot.group)}: ${amps} A ${slot.type === 'ato' ? 'şalter (ATO)' : 'sigorta (ATM)'} tak. R622: bu kanalda en az ${minAwgFor(slot.type, amps)} AWG kablo kullan.`)]
    })
  }), 'Her kanalın sigortasını takmadan önce kablo kalınlığını bu değere göre seç (R622).', pdNodes.map(n => n.id))

  add('branches', 'Güç kolları: dağıtım kartı kanalından cihaza', wireItems('branches', wiresOf('branches', (a, b) => portOrder(a) - portOrder(b))),
    'Her kanalda önce + (kırmızı) sonra − (siyah) kabloyu bağla; kanalın çiftini ayrı bir kanala karıştırma.')

  add('motors', 'Motor faz kabloları', wireItems('motors', wiresOf('motors')),
    'A, B, C fazlarını motor ile sürücü arasında aynı sırayla bağla; sıra karışırsa motor ters döner.')

  const vrms = nodesWhere(d => d.role === 'regulator' || d.role === 'sub_pd')
  add('regulators', 'VRM / MPM çıkışları', [
    ...vrms.map(n => textItem('regulators', n.id, `${nameOf(n)} girişini dağıtım kartından besle; çıkışlar yalnız aşağıdaki cihazlara gider.`)),
    ...wireItems('regulators', wiresOf('regulators', (a, b) => portOrder(a) - portOrder(b))),
  ], undefined, vrms.map(n => n.id))

  add('rio', 'roboRIO, radyo ve RSL gücü', wireItems('rio', wiresOf('rio')),
    'roboRIO 10 A, radyo 10 A kanaldan beslenir; RSL, roboRIO RSL çıkışına bağlanır.')

  const can = canOrdered()
  const term = nodesWhere(d => d.role === 'terminator' || d.canTermination === 'switch')
  const canIds = p.nodes.filter(n => n.canId !== undefined)
  add('can', 'CAN zinciri', [
    ...wireItems('can', can),
    ...p.nodes.filter(n => n.termination && catalog[n.device]?.canTermination === 'switch').map(n => textItem('can', `term:${n.id}`, `${nameOf(n)} sonlandırma (TERM) anahtarını AÇ: zincirin sonu burası.`)),
    ...p.nodes.filter(n => catalog[n.device]?.role === 'terminator').map(n => textItem('can', `term:${n.id}`, `${nameOf(n)} zincirin son cihazına tak (120 Ω).`)),
    ...canIds.map(n => textItem('can', `id:${n.id}`, `${nameOf(n)}: CAN ID ${n.canId} olarak ata.`)),
  ], 'Zinciri roboRIO\'dan başlayıp son cihaza doğru bağla: sarı = CANH, yeşil = CANL, 22 AWG bükümlü çift. Son cihazda sonlandırma olmalı.', term.map(n => n.id))

  add('io', 'Sensörler, Ethernet ve USB', wireItems('io', wiresOf('io')),
    'Sensör kablolarını sinyal ve güç ayrı kalacak şekilde, motor kablolarından uzak ilerlet.')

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
        out.push(`  - ${w.colorName}, ${w.awg} AWG (${fmt(w.mm2)} mm²)${w.lengthCm ? `, yaklaşık ${w.lengthCm} cm` : ''}`)
        for (const e of [w.from, w.to]) out.push(`  - ${e.label}: ${endLine(e)}`)
      }
    }
    out.push('')
  })
  const src = usedSources(steps)
  if (src.length && steps[0]?.id !== 'empty') out.push('## Kaynaklar', '', ...src.map(s => `- ${s.title}: ${s.url}`), '')
  return out.join('\n')
}
