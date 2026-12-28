// CAN wiring practice: WPILib/CTRE/REV docs (daisy chain, two 120 ohm terminators, H = yellow, L = green).
// Second bus: 2026 Game Manual R717 (a CANivore on the roboRIO USB adds a CAN bus; each bus is checked on its own).
// Systemcore: five separate buses S0-S4, each with 120 ohm inside, so each needs its own far-end terminator:
// https://docs.wpilib.org/en/latest/docs/hardware/hardware-basics/can-wiring-basics.html ; a CANivore stays legal on it in 2027:
// https://community.firstinspires.org/2026-event-robot-rule-preview-for-2027-season-part-1
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import { partnerPort } from '../../project'
import type { Project } from '../../project'
import type { Nets } from '../nets'
import type { Ctx, Finding, Rule } from '../validate'
import type { Tr } from '../../i18n'

const defOf = (p: Project, id: string): DeviceDef | undefined => catalog[p.nodes.find(n => n.id === id)?.device ?? '']
const nameOf = (p: Project, id: string) => {
  const n = p.nodes.find(x => x.id === id)
  return n?.label ?? (n && catalog[n.device]?.name) ?? id
}
const finding = (severity: Finding['severity'], message: string, nodeIds: string[], wireIds: string[] = []): Finding =>
  ({ severity, rule: 'iyi-uygulama', message, nodeIds: [...new Set(nodeIds)], wireIds })
const canPorts = (d: DeviceDef | undefined, kind: 'can_h' | 'can_l') => (d?.ports ?? []).filter(x => x.kind === kind)
const hasCanWire = (p: Project, id: string) => p.wires.some(w => [w.from, w.to].some(r => r[0] === id && /^can_[hl]/.test(r[1])))

/** What the robot's controller is called in messages: "roboRIO" or "Systemcore"; with none placed, the one the season asks for. */
export const controllerName = (p: Project): string => p.nodes.map(n => catalog[n.device]).find(d => d?.role === 'controller')?.name.split(' ')[0] ?? (p.ruleset === '2027' ? 'Systemcore' : 'roboRIO')
/** Tag of a finding taken from 2027 blog posts and vendor docs: the 2027 manual has no published rule numbers yet. */
export const previewTag = (L: Tr) => L('2027 önizlemesi', '2027 preview')
/** A robot controller of the 2027 control system (Systemcore), not covered by the 2026 manual. */
export const isNewController = (d: DeviceDef | undefined) => d?.role === 'controller' && d.legalFrom !== undefined
/** The robot runs on a Systemcore: its headers and terminals differ from a roboRIO's. */
export const onSystemcore = (p: Project) => p.nodes.some(n => isNewController(catalog[n.device]))
/** 2026 rule numbers do not fit this robot's control wiring: a 2027 project, or a Systemcore in a 2026 one. */
export const isPreview = (p: Project) => p.ruleset === '2027' || onSystemcore(p)

/** The `usb` lead of a part reaches a USB port (not just any signal pin) of a host: by default the controller only (CANivore, R717). */
export const usbAttached = (p: Project, nets: Nets, id: string, hosts: DeviceDef['role'][] = ['controller']) =>
  nets.ports(nets.of([id, 'usb'])).some(r => hosts.includes(defOf(p, r[0])?.role) && /^usb\d*$/.test(r[1]))

interface Bus { root: string; name: string; wired: boolean; hNet: number; onNet: (id: string) => boolean }

/** The CAN pin pairs of a part, e.g. S0-S4 of a Systemcore; `tag` tells the pairs of one part apart. */
export const canPairs = (d: DeviceDef | undefined): { h: string; l: string; tag: string }[] =>
  canPorts(d, 'can_h').flatMap((x) => { const l = d && partnerPort(d, x.id); return l ? [{ h: x.id, l, tag: x.id.replace(/^can_h_?/, '').toUpperCase() }] : [] })
const pairWired = (p: Project, id: string, c: { h: string; l: string }) =>
  p.wires.some(w => [w.from, w.to].some(r => r[0] === id && (r[1] === c.h || r[1] === c.l)))

// Parts that carry a CAN id and must sit on a bus: everything with CAN ports except roots, splices and terminators.
const NOT_DEVICES = new Set<DeviceDef['role']>(['controller', 'can_bridge', 'junction', 'terminator'])

/**
 * The controller's buses (one on a roboRIO, one per wired S0-S4 pair on a Systemcore) and one bus per CANivore that is on
 * the controller's USB or has a CAN wire. A controller bus exists once a wire touches its CAN ports, or with no wire when a CAN device sits on no CANivore bus (so that device is reported).
 * A CAN-wired CANivore off the USB still gets the per-bus checks; `usbHost` reports the lead.
 */
export function buses({ project: p, nets }: Ctx): { list: Bus[]; canNodes: Project['nodes']; devices: Project['nodes'] } {
  const role = (id: string) => defOf(p, id)?.role
  const onNet = (id: string, kind: 'can_h' | 'can_l', net: number) => canPorts(defOf(p, id), kind).some(x => nets.of([id, x.id]) === net)
  const bus = (r: string, pair = canPairs(defOf(p, r))[0]!): Bus => {
    const hNet = nets.of([r, pair.h]), lNet = nets.of([r, pair.l])
    const name = `${nameOf(p, r)}${defOf(p, r)?.role === 'controller' && pair.tag ? ` ${pair.tag}` : ''}`
    return { root: r, name, wired: pairWired(p, r, pair), hNet, onNet: id => onNet(id, 'can_h', hNet) && onNet(id, 'can_l', lNet) }
  }
  const canNodes = p.nodes.filter(n => canPorts(defOf(p, n.id), 'can_h').length || canPorts(defOf(p, n.id), 'can_l').length)
  const devices = canNodes.filter(n => !NOT_DEVICES.has(role(n.id)))
  const list = p.nodes.filter(n => role(n.id) === 'can_bridge' && (usbAttached(p, nets, n.id) || hasCanWire(p, n.id))).map(n => bus(n.id))
  const ctrls = p.nodes.filter(n => role(n.id) === 'controller')
  const first = ctrls.find(c => hasCanWire(p, c.id))
    ?? (devices.some(d => !list.some(b => b.onNet(d.id))) ? ctrls[0] : undefined)
  const pairs = first ? canPairs(defOf(p, first.id)) : []
  const wired = pairs.filter(c => pairWired(p, first!.id, c))
  // Two joined Systemcore buses are one net: keep one, `joined` reports it.
  const own = (wired.length ? wired : pairs.slice(0, 1)).map(c => bus(first!.id, c)).filter((b, i, all) => all.findIndex(x => x.hNet === b.hNet) === i)
  return { list: [...own, ...list], canNodes, devices }
}

const missing: Rule = (ctx) => {
  const { L } = ctx
  const { list, canNodes, devices } = buses(ctx)
  const p = ctx.project
  // With no roboRIO at all, R701 already reports it.
  if (!list.length || !p.nodes.some(n => defOf(p, n.id)?.role === 'controller')) return []
  const roots = list.map(b => b.name).join(L(' ya da ', ' or '))
  // A controller with bare CAN ports is not on any chain by choice; another bus's root says nothing about it.
  const skip = (id: string) => defOf(p, id)?.role === 'junction' || (defOf(p, id)?.role === 'controller' && !hasCanWire(p, id))
  return canNodes.filter(n => !list.some(b => b.onNet(n.id)) && !skip(n.id)).map(n => defOf(p, n.id)?.role === 'pd'
    // The PD runs without CAN; only its per-channel telemetry and the switchable channel need the bus.
    ? finding('warning', L(`${nameOf(p, n.id)} CAN zincirine bağlı değil; kanal başına akım telemetrisi ve anahtarlı kanal kontrolü için CAN hattına bağlanmalı.`, `${nameOf(p, n.id)} is not on the CAN chain; connect it to the bus for per-channel current telemetry and control of the switched channel.`), [n.id])
    : finding('error', L(`${nameOf(p, n.id)} CAN zincirine bağlı değil (H ve L hatlarının ikisi de ${roots} kökünden ona ulaşmalı).`, `${nameOf(p, n.id)} is not on the CAN chain (both H and L must reach it from ${roots}).`), [n.id]))
}

const swapped: Rule = (ctx) => {
  const { L } = ctx
  const { project: p, nets } = ctx
  if (!buses(ctx).list.length) return []
  const seen = new Set<number>()
  return p.wires.flatMap((w) => {
    const net = nets.of(w.from)
    if (seen.has(net)) return []
    seen.add(net)
    const kinds = nets.ports(net).map(r => defOf(p, r[0])?.ports.find(x => x.id === r[1])?.kind)
    if (!kinds.includes('can_h') || !kinds.includes('can_l')) return []
    return [finding('error', L('CAN H ve CAN L aynı hatta: kablolar ters ya da kısa devre.', 'CAN H and CAN L on the same net: wires swapped or shorted.'),
      nets.ports(net).map(r => r[0]), p.wires.filter(x => nets.of(x.from) === net).map(x => x.id))]
  })
}

/** Node-to-node links on one H net (a wire through a junction links the junction, not the parts beyond it). */
export function hEdges({ project: p, nets }: Ctx, hNet: number) {
  const edges = new Map<string, Set<string>>()
  for (const w of p.wires) {
    if (nets.of(w.from) !== hNet) continue
    for (const [x, y] of [[w.from[0], w.to[0]], [w.to[0], w.from[0]]] as const) edges.set(x, (edges.get(x) ?? new Set()).add(y))
  }
  return edges
}

/** The parts reached through each neighbour of `j` without passing `j`; `skip` neighbours are left out. */
function arms(edges: Map<string, Set<string>>, j: string, skip?: string): Set<string>[] {
  const left = new Set(edges.get(j))
  if (skip) left.delete(skip)
  const out: Set<string>[] = []
  while (left.size) {
    const start = left.values().next().value!
    const comp = new Set([start]), todo = [start]
    for (let cur = todo.pop(); cur; cur = todo.pop()) {
      for (const nx of edges.get(cur) ?? []) if (nx !== j && !comp.has(nx)) { comp.add(nx); todo.push(nx) }
    }
    comp.forEach(id => left.delete(id))
    out.push(comp)
  }
  return out
}

const termination: Rule = (ctx) => {
  const { L } = ctx
  const { list, canNodes } = buses(ctx)
  const { project: p } = ctx
  const isDevice = (id: string) => defOf(p, id)?.role !== 'junction'
  // A root with bare CAN ports has no chain to terminate; `missing` already names every device left off it.
  return list.filter(b => b.wired).flatMap((b) => {
    const ends = canNodes.filter((n) => {
      const d = defOf(p, n.id)
      return b.onNet(n.id) && (d?.canTermination === 'fixed' || (d?.canTermination === 'switch' && n.termination === true))
    })
    if (ends.length === 2) {
      const edges = hEdges(ctx, b.hNet)
      // An end has one H link. Hanging off a junction it is still mid-bus when two other arms carry 2+ parts each
      // (a single-part stub, like the usual WAGO splice, does not move the end). It is also not an end when the other
      // terminated part alone forms one arm and the chain runs on in another: both terminations then sit at one end.
      const devs = (a: Set<string>) => [...a].filter(isDevice).length
      const mid = (id: string) => {
        const links = [...(edges.get(id) ?? [])]
        if (links.length > 1) return true
        const j = links[0]
        if (!j || isDevice(j)) return false
        const as = arms(edges, j, id), other = ends.find(e => e.id !== id)!.id
        return as.filter(a => devs(a) >= 2).length >= 2
          || (id !== b.root && as.some(a => a.has(other) && devs(a) === 1) && as.some(a => devs(a) >= 2))
      }
      return ends.filter(n => mid(n.id)).map(n => finding('error',
        L(`${nameOf(p, n.id)} sonlandırılmış ama zincirin ortasında; sonlandırma direnci zincirin iki ucunda olmalı, ondan sonra cihaz bağlanmaz.`, `${nameOf(p, n.id)} is terminated but sits in the middle of the chain; the termination resistors belong at the two ends, with no device after them.`), [n.id]))
    }
    const names = ends.map(n => nameOf(p, n.id)).join(', ') || L('yok', 'none')
    return [finding('error', L(`${b.name} CAN hattında tam 2 sonlandırma direnci olmalı (şu an ${ends.length}: ${names}).`, `The CAN bus of ${b.name} needs exactly 2 termination resistors (now ${ends.length}: ${names}).`), ends.map(n => n.id))]
  })
}

/**
 * Star topology: a junction on the H net whose removal leaves two or more downstream arms (not the one holding the controller) of two or more CAN devices each.
 * A stub to a single device (the usual WAGO splice) stays legal.
 */
const star: Rule = ctx => buses(ctx).list.flatMap((b) => {
  const p = ctx.project
  const edges = hEdges(ctx, b.hNet)
  const isDevice = (id: string) => defOf(p, id)?.role !== 'junction'
  return p.nodes.filter(n => defOf(p, n.id)?.role === 'junction' && edges.has(n.id)).flatMap((j) => {
    // Devices per arm; the arm holding the controller is the upstream trunk and is skipped.
    const counts = arms(edges, j.id).filter(a => !a.has(b.root)).map(a => [...a].filter(isDevice).length)
    return counts.filter(c => c >= 2).length >= 2
      ? [finding('warning', ctx.L(`${nameOf(p, j.id)} CAN hattını birden fazla cihazlı kollara ayırıyor; CAN hattı yıldız değil, tek zincir (daisy chain) olmalı.`, `${nameOf(p, j.id)} splits the CAN bus into branches with several devices; CAN must be one daisy chain, not a star.`), [j.id])]
      : []
  })
})

/** Same device type and id on one bus. A device on no bus clashes with every bus (it may be wired to any of them). */
export const duplicateIds: Rule = (ctx) => {
  const { L } = ctx
  const { project: p } = ctx
  const { list } = buses(ctx)
  const busOf = (id: string) => list.findIndex(b => b.onNet(id))
  const groups = new Map<string, string[]>()
  for (const n of p.nodes) if (n.canId !== undefined) groups.set(`${n.device}:${n.canId}`, [...(groups.get(`${n.device}:${n.canId}`) ?? []), n.id])
  return [...groups].flatMap(([k, ids]) => {
    const bus = ids.map(busOf)
    const clash = ids.filter((_, i) => bus.some((b, j) => j !== i && (b === bus[i] || b < 0 || bus[i]! < 0)))
    return clash.length > 1
      ? [finding('warning', L(`${clash.map(id => nameOf(p, id)).join(', ')} aynı CAN kimliğini (${k.split(':')[1]}) kullanıyor; aynı tür cihazların kimliği aynı hatta farklı olmalı.`, `${clash.map(id => nameOf(p, id)).join(', ')} share CAN ID ${k.split(':')[1]}; devices of one type need different IDs on the same bus.`), clash)]
      : []
  })
}

/** Every device on a bus needs its own CAN id; a new part has none (real devices ship as id 0). */
export const unsetIds: Rule = (ctx) => {
  const { L } = ctx
  const { list, devices } = buses(ctx)
  const p = ctx.project
  return list.flatMap((b) => {
    const none = devices.filter(n => n.canId === undefined && b.onNet(n.id))
    return none.length
      ? [finding('warning', L(`${b.name} CAN hattında CAN kimliği verilmemiş cihazlar var: ${none.map(n => nameOf(p, n.id)).join(', ')}.`, `The CAN bus of ${b.name} has devices without a CAN ID: ${none.map(n => nameOf(p, n.id)).join(', ')}.`), none.map(n => n.id))]
      : []
  })
}

/** S0-S4 of a Systemcore are separate buses; a chain that starts on one may not end on another. */
const joined: Rule = ({ project: p, nets, L }) => p.nodes.filter(n => defOf(p, n.id)?.role === 'controller').flatMap((n) => {
  const pairs = canPairs(defOf(p, n.id)).filter(c => pairWired(p, n.id, c))
  const shared = pairs.filter(c => pairs.some(o => o !== c && (nets.of([n.id, o.h]) === nets.of([n.id, c.h]) || nets.of([n.id, o.l]) === nets.of([n.id, c.l]))))
  const tags = shared.map(c => c.tag).join(', ')
  return shared.length
    ? [finding('error', L(`${nameOf(p, n.id)} CAN portları ${tags} birbirine bağlı; her port ayrı bir CAN hattıdır, zincir bir portta başlar ve sonlandırıcıda biter.`, `CAN ports ${tags} of ${nameOf(p, n.id)} are joined; each port is a separate CAN bus, a chain starts at one port and ends at a terminator.`), [n.id])]
    : []
})

/** R717: a CANivore bus reaches the controller only through its USB lead. */
const usbHost: Rule = ({ project: p, nets, L }) => p.nodes
  .filter(n => defOf(p, n.id)?.role === 'can_bridge' && hasCanWire(p, n.id) && !usbAttached(p, nets, n.id))
  .map(n => ({ ...finding('error', L(`${nameOf(p, n.id)} USB ucu ${controllerName(p)} USB portuna bağlı değil; bu CAN hattındaki cihazlar kontrolcüye ulaşamaz.`, `The USB lead of ${nameOf(p, n.id)} is not on a ${controllerName(p)} USB port; devices on this CAN bus cannot reach the controller.`), [n.id]), rule: isPreview(p) ? previewTag(L) : 'R717' }))

export const canRules: Rule[] = [missing, swapped, joined, termination, star, duplicateIds, unsetIds, usbHost]
