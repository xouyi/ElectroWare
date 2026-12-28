// "Subsystem sheets": the robot cut into one printable page per zone, plus core and checklist pages. Pure: the app only
// draws what comes out of here. A page project may hold virtual wires whose far end is not on the page (see `stubs`).
import { wireTotals } from './bom'
import { AIR_ROLES, catalog, paletteGroup, shortOf } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { isNewController } from './engine/rules/can'
import { manualChecks2027 } from './engine/rules/season'
import { validate } from './engine/validate'
import { buildGuide, wireLine } from './guide'
import { translator } from './i18n'
import type { Lang } from './i18n'
import { nodeBox, nodesInZone, notesInZone } from './project'
import type { PortRef, Project, ProjectNode, Wire, Zone } from './project'
import type { Pt } from './route'
import { tagText } from './virtual'
import { portLabel, wireInfo } from './wireInfo'

export interface Sheet {
  kind: 'overview' | 'zone' | 'core' | 'checklist'
  title: string
  subtitle?: string
  /** Zone and core pages: the parts on the page and every wire they list. */
  project?: Project
  /** Ids of the wires in the page's table. */
  wires?: string[]
  /** Wires that leave the page: the end that is on it, and the tag naming the other one. */
  stubs?: { wire: Wire; at: PortRef; text: string }[]
  checklist?: { title: string; items: string[] }[]
}

/** Free cells between the hub column and the zone, and between two hubs. */
const HUB_GAP = 12
const STACK_GAP = 4

const roleOf = (n: ProjectNode) => catalog[n.device]?.role
const isHub = (n: ProjectNode) => roleOf(n) === 'controller' || roleOf(n) === 'pd'
const isFeeder = (n: ProjectNode) => ['sub_pd', 'regulator', 'converter', 'pneumatics', 'servo_power'].includes(roleOf(n) ?? '')

/** The page's copy of the project: `parts` placed, wires with both ends there drawn, the others virtual. */
function pageProject(p: Project, nodes: ProjectNode[], wires: Wire[], zone: Zone | undefined, lang: Lang): Pick<Sheet, 'project' | 'wires' | 'stubs'> {
  const on = new Set(nodes.map(n => n.id))
  const moved = new Set(nodes.filter((n) => { const o = p.nodes.find(x => x.id === n.id)!; return o.x !== n.x || o.y !== n.y }).map(n => n.id))
  const stubs: NonNullable<Sheet['stubs']> = []
  const drawn = wires.map((w): Wire => {
    const { virtual: _drop, ...rest } = w
    // Hand corners only still fit when neither end was moved.
    const kept = moved.has(w.from[0]) || moved.has(w.to[0]) ? { ...rest, waypoints: [] } : rest
    if (on.has(w.from[0]) && on.has(w.to[0])) return kept
    const [at, other] = on.has(w.from[0]) ? [w.from, w.to] : [w.to, w.from]
    const wire = { ...kept, virtual: true }
    stubs.push({ wire, at, text: tagText(p, other, lang) })
    return wire
  })
  const noteIds = new Set(zone ? notesInZone(p, zone.id) : [])
  return {
    project: { ...p, nodes, wires: drawn, zones: zone ? [zone] : [], notes: (p.notes ?? []).filter(n => noteIds.has(n.id)) },
    wires: drawn.map(w => w.id),
    stubs,
  }
}

/** The zone's parts stay put; the hubs (and regulators feeding the zone) stand in a column to its left. */
function zonePage(p: Project, z: Zone, lang: Lang) {
  const members = new Set(nodesInZone(p, z.id))
  const wires = p.wires.filter(w => members.has(w.from[0]) || members.has(w.to[0]))
  const feeding = new Set(wires.flatMap(w => [w.from[0], w.to[0]]))
  const outside = p.nodes.filter(n => !members.has(n.id) && (isHub(n) || (feeding.has(n.id) && isFeeder(n))))
  const inside = p.nodes.filter(n => members.has(n.id))
  const rank = (n: ProjectNode) => ({ controller: 0, pd: 1 } as Record<string, number>)[roleOf(n) ?? ''] ?? 2
  outside.sort((a, b) => rank(a) - rank(b))
  const boxes = [z, ...inside.map(nodeBox)]
  const left = Math.min(...boxes.map(b => b.x))
  const middle = (Math.min(...boxes.map(b => b.y)) + Math.max(...boxes.map(b => b.y + b.h))) / 2
  const tall = outside.reduce((s, n) => s + nodeBox(n).h + STACK_GAP, -STACK_GAP)
  let y = Math.round(middle - tall / 2)
  const hubs = outside.map((n) => {
    const b = nodeBox(n)
    const placed = { ...n, x: Math.floor(left - HUB_GAP - b.w), y }
    y += b.h + STACK_GAP
    return placed
  })
  return pageProject(p, [...hubs, ...inside], wires, z, lang)
}

/** Part names as the sheets use them: the label, else the short name, numbered when two share it. */
export function partNames(p: Project): Map<string, string> {
  const base = (n: ProjectNode) => n.label ?? shortOf(catalog[n.device]) ?? n.device
  const total = new Map<string, number>()
  for (const n of p.nodes) total.set(base(n), (total.get(base(n)) ?? 0) + 1)
  const seen = new Map<string, number>()
  return new Map(p.nodes.map((n) => {
    const b = base(n)
    seen.set(b, (seen.get(b) ?? 0) + 1)
    return [n.id, total.get(b)! > 1 ? `${b} ${seen.get(b)}` : b]
  }))
}

export function checklist(p: Project, lang: Lang = 'tr'): NonNullable<Sheet['checklist']> {
  const L = translator(lang)
  const names = partNames(p)
  const node = (id: string) => p.nodes.find(n => n.id === id)!
  const def = (id: string) => catalog[node(id).device]!
  const nets = buildNets(p)
  const pinName = (r: PortRef) => `${names.get(r[0])} ${portLabel(def(r[0]).ports.find(x => x.id === r[1])!.label, lang)}`
  /** "Kraken X60 (Shooter top)", or the short name alone. */
  const loadName = (id: string) => { const n = node(id), short = shortOf(def(id))!.replace(/\s*\(.*\)$/, ''); return n.label && n.label !== short ? `${short} (${n.label})` : short }

  const channels = traceFeeds(p, nets).filter(f => def(f.sourceNodeId).role === 'pd')
    .sort((a, b) => a.slot.id.localeCompare(b.slot.id))
    .map((f) => {
      const awgs = p.wires.filter(w => f.wireIds.includes(w.id)).map(w => w.awg)
      return [
        `${shortOf(def(f.sourceNodeId))} CH${Number(f.slot.id.replace(/\D/g, ''))}`,
        f.amps === undefined ? L('sigortasız', 'no fuse') : `${f.amps} A`,
        f.loadNodeIds.map(loadName).join(', ') || '—',
        awgs.length ? `${Math.max(...awgs)} AWG` : '—',
      ].join(' · ')
    })

  const can = buildGuide(p, lang).filter(s => s.id === 'can' || s.id.startsWith('can:')).flatMap((s) => {
    const chain: string[] = []
    for (const i of s.items) {
      const w = i.wire
      const [a, b] = [w?.from.ref, w?.to.ref]
      // One line of the pair is enough to walk the chain.
      if (!a || !b || (!a[1].startsWith('can_h') && !b[1].startsWith('can_h'))) continue
      for (const id of [a[0], b[0]]) if (!chain.includes(id)) chain.push(id)
    }
    if (!chain.length) return []
    const ends = chain.filter((id) => {
      const d = def(id)
      return d.role === 'terminator' || d.canTermination === 'fixed' || (d.canTermination === 'switch' && node(id).termination === true)
    })
    return [
      `${s.title}: ${chain.map(id => names.get(id)).join(' → ')}`,
      L(`Sonlandırma noktaları: ${ends.map(id => names.get(id)).join(', ') || 'yok'}`, `Termination points: ${ends.map(id => names.get(id)).join(', ') || 'none'}`),
    ]
  })

  const sensors = p.nodes.filter(n => catalog[n.device] && paletteGroup(catalog[n.device]!) === 'sensor').map((n) => {
    const ports = def(n.id).ports
    const pins = ports.filter(x => x.kind === 'signal').flatMap(x => nets.ports(nets.of([n.id, x.id])))
      .filter(r => def(r[0]).role === 'controller').map(pinName)
    const wired = (kind: string) => ports.some(x => x.kind === kind && p.wires.some(w => [w.from, w.to].some(r => r[0] === n.id && r[1] === x.id)))
    const where = pins.length ? [...new Set(pins)].join(', ') : wired('can_h') ? 'CAN' : wired('ethernet') ? 'Ethernet' : L('kontrolcüye bağlı değil', 'not connected to the controller')
    return `${names.get(n.id)} · ${where}`
  })

  const leds = p.nodes.filter(n => n.device === 'led_strip').map((n) => {
    const from = nets.ports(nets.of([n.id, 'pos'])).filter(r => r[0] !== n.id && def(r[0]).role !== 'junction').map(pinName)
    return `${names.get(n.id)} · ${L('besleme', 'supply')}: ${from.join(', ') || L('bağlı değil', 'not connected')}`
  })

  const findings = validate(p, lang)
  const errors = findings.filter(f => f.severity === 'error').length
  const result = findings.length
    ? L(`Uygulama denetimi: ${errors} hata / ${findings.length - errors} uyarı`, `App check: ${errors} ${errors === 1 ? 'error' : 'errors'} / ${findings.length - errors} ${findings.length - errors === 1 ? 'warning' : 'warnings'}`)
    : L('Uygulama denetimi: bulgu yok', 'App check: no findings')

  // Rule numbers only where shared/engine/rules has the same check; a Systemcore's controller and radio values are previews.
  const controllers = p.nodes.filter(n => roleOf(n) === 'controller')
  const preview = p.ruleset === '2027' || controllers.some(n => isNewController(catalog[n.device]))
  const rule = (text: string, ...ids: string[]) => (ids.length ? `${text} (${ids.join(', ')})` : text)
  const inspection = [
    L('Akü sabitlenmiş, SB50 fişi tam oturmuş', 'Battery secured and SB50 seated'),
    L('Ana şaltere ulaşılabiliyor ve etiketli', 'Main breaker reachable and labelled'),
    L('Her PD kanalında yukarıda yazan sigorta/şalter takılı', 'Every PD channel has the breaker listed above'),
    L('Açıkta çıplak iletken yok, her uç tam oturmuş (çekme testi)', 'No bare conductor showing, every terminal fully seated (tug test)'),
    rule(L('Kablo kalınlığı şaltere uygun', 'Wire gauge matches the breaker'), 'R622'),
    L('Şasi yalıtımı: 12 V uçları ile şasi arasında süreklilik yok', 'Frame isolation: no continuity between the 12 V terminals and the frame'),
    L('CAN iki ucunda da sonlandırılmış', 'CAN termination at both ends'),
    rule(L('RSL takılı ve görünüyor, köprü kablosu takılı', 'RSL mounted and visible, jumper fitted'), 'R709'),
    rule(L('Radyo kurallara uygun besleniyor, Ethernet tam oturmuş', 'Radio powered as the rules require and Ethernet seated'), ...(preview ? ['R616'] : ['R616', 'R617', 'R703'])),
    rule(L('Kontrolcü gücü kendine ayrılmış kanalda', 'Controller power on its dedicated channel'), ...(preview ? [] : ['R615'])),
    L("Sensörlerin 5 V hattında kısa devre yok", 'Sensors’ 5 V not shorted'),
    L("LED'ler regüle 5 V'tan besleniyor", 'LEDs on a regulated 5 V supply'),
    ...(p.nodes.some(n => AIR_ROLES.includes(roleOf(n))) ? [
      L('Emniyet valfi 125 psi, kompresör ~120 psi’de duruyor, çalışma basıncı en çok 60 psi', 'Relief valve at 125 psi, compressor stops at ~120 psi, working pressure 60 psi at most'),
      L('Tahliye vanası kolay ulaşılır; açılınca bütün basınç boşalıyor', 'Vent valve easy to reach; opening it releases all pressure'),
      L('Solenoid gerilimi (12V/24V) modülde ve valflerde aynı', 'Solenoid voltage (12V/24V) the same on the module and the valves'),
    ] : []),
    L('Kablolar bağlanmış ve hareketli parçalardan uzak', 'Wires tied down and clear of moving parts'),
    ...(p.zones ?? []).map(z => L(`${z.name}: tam hareket boyunca kablolar serbest`, `${z.name}: wires clear through full travel`)),
    L('Yazılım sürümleri ve CAN ID\'leri not edildi', 'Firmware and CAN IDs noted'),
  ]

  return [
    { title: L('Güç dağıtım kanalları', 'Power distribution channels'), items: channels },
    { title: L('CAN zinciri', 'CAN chain'), items: can },
    { title: L('Sensörler', 'Sensors'), items: sensors },
    { title: L('LED şeridi', 'LED strip'), items: leds },
    { title: L('Genel kontrol', 'General inspection'), items: inspection },
    { title: L('2027 önizlemesi: gözle bakılacaklar', '2027 preview: check by eye'), items: p.ruleset === '2027' ? manualChecks2027(L) : [] },
    { title: L('Otomatik denetim', 'Automatic check'), items: [result] },
  ].filter(g => g.items.length)
}

/** The pages in print order. */
export function sheetProjects(p: Project, lang: Lang = 'tr'): Sheet[] {
  const L = translator(lang)
  const zones = p.zones ?? []
  const zoned = new Set(zones.flatMap(z => nodesInZone(p, z.id)))
  const core = p.nodes.filter(n => !zoned.has(n.id))
  const coreIds = new Set(core.map(n => n.id))
  return [
    { kind: 'overview', title: L('Genel görünüm', 'Overview') },
    ...zones.map((z): Sheet => ({ kind: 'zone', title: z.name, subtitle: z.description, ...zonePage(p, z, lang) })),
    ...(core.length
      ? [{ kind: 'core' as const, title: L('Ana güç ve kontrol', 'Core power and control'), ...pageProject(p, core, p.wires.filter(w => coreIds.has(w.from[0]) && coreIds.has(w.to[0])), undefined, lang) }]
      : []),
    { kind: 'checklist', title: L('Elektrik kontrol listesi', 'Electrical checklist'), checklist: checklist(p, lang) },
  ]
}

/** The channel and fuse protecting a wire; a regulator output's channel id ("OUT_12V_2A") reads as printed on the part. */
export const protectionOf = (p: Project, wireId: string, lang: Lang = 'tr') =>
  wireInfo(p, wireId, true, lang)?.fuse?.replace(/^OUT_(\d+V)(?:_(\w+))?/, (_, v, a) => (a ? `${v}/${a}` : `${v} OUT`)) ?? ''

export interface SheetRow { id: string; from: string; to: string; awg: string; color: string; protection: string; mm: number }

/**
 * The wire table of a page, in build-guide order and with its names. Read from the whole project: lengths are those of
 * the robot as drawn (`routes`), not of the page's rearranged layout.
 */
export function sheetRows(p: Project, ids: readonly string[], routes: ReadonlyMap<string, Pt[]>, lang: Lang = 'tr'): SheetRow[] {
  const wanted = new Set(ids)
  return buildGuide(p, lang).flatMap(s => s.items).flatMap((i) => {
    const w = i.wireId && wanted.has(i.wireId) ? p.wires.find(x => x.id === i.wireId) : undefined
    if (!w || !i.wire) return []
    const { cable, from, to } = i.wire
    return [{
      id: w.id,
      from: from.label,
      to: to.label,
      awg: cable ? '—' : `${w.awg} AWG`,
      color: cable ? wireLine(i.wire, lang) : i.wire.colorName,
      protection: protectionOf(p, w.id, lang),
      mm: wireTotals({ ...p, wires: [w] }, routes, lang).totalMm,
    }]
  })
}
