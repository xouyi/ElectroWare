// CAN wiring practice: WPILib/CTRE/REV docs (daisy chain, two 120 ohm terminators, H = yellow, L = green).
// Second bus: 2026 Game Manual R717 (a CANivore on the roboRIO USB adds a CAN bus; each bus is checked on its own).
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import type { Project } from '../../project'
import type { Nets } from '../nets'
import type { Ctx, Finding, Rule } from '../validate'

const defOf = (p: Project, id: string): DeviceDef | undefined => catalog[p.nodes.find(n => n.id === id)?.device ?? '']
const nameOf = (p: Project, id: string) => {
  const n = p.nodes.find(x => x.id === id)
  return n?.label ?? (n && catalog[n.device]?.name) ?? id
}
const finding = (severity: Finding['severity'], message: string, nodeIds: string[], wireIds: string[] = []): Finding =>
  ({ severity, rule: 'iyi-uygulama', message, nodeIds: [...new Set(nodeIds)], wireIds })
const canPorts = (d: DeviceDef | undefined, kind: 'can_h' | 'can_l') => (d?.ports ?? []).filter(x => x.kind === kind)
const hasCanWire = (p: Project, id: string) => p.wires.some(w => [w.from, w.to].some(r => r[0] === id && /^can_[hl]/.test(r[1])))

/** A CANivore's USB-C lead reaches a controller's USB host port (not just any signal pin). */
export const usbAttached = (p: Project, nets: Nets, id: string) =>
  nets.ports(nets.of([id, 'usb'])).some(r => defOf(p, r[0])?.role === 'controller' && r[1] === 'usb')

interface Bus { root: string; hNet: number; onNet: (id: string) => boolean }

/**
 * The roboRIO bus (once a wire touches a controller's CAN ports) and one bus per CANivore that is on the roboRIO USB
 * or has a CAN wire. A CAN-wired CANivore off the USB still gets the per-bus checks; `usbHost` reports the lead.
 */
function buses({ project: p, nets }: Ctx): { list: Bus[]; canNodes: Project['nodes'] } {
  const role = (id: string) => defOf(p, id)?.role
  const ctrls = p.nodes.filter(n => role(n.id) === 'controller')
  const first = ctrls.find(c => hasCanWire(p, c.id))
  const bridges = p.nodes.filter(n => role(n.id) === 'can_bridge' && (usbAttached(p, nets, n.id) || hasCanWire(p, n.id)))
  const onNet = (id: string, kind: 'can_h' | 'can_l', net: number) => canPorts(defOf(p, id), kind).some(x => nets.of([id, x.id]) === net)
  const list = [...(first ? [first] : []), ...bridges].map((r): Bus => {
    const hNet = nets.of([r.id, 'can_h']), lNet = nets.of([r.id, 'can_l'])
    return { root: r.id, hNet, onNet: id => onNet(id, 'can_h', hNet) && onNet(id, 'can_l', lNet) }
  })
  const canNodes = p.nodes.filter(n => canPorts(defOf(p, n.id), 'can_h').length || canPorts(defOf(p, n.id), 'can_l').length)
  return { list, canNodes }
}

const missing: Rule = (ctx) => {
  const { list, canNodes } = buses(ctx)
  if (!list.length) return []
  const p = ctx.project
  const roots = list.map(b => nameOf(p, b.root)).join(' ya da ')
  // A controller with bare CAN ports is not on any chain by choice; another bus's root says nothing about it.
  const skip = (id: string) => defOf(p, id)?.role === 'junction' || (defOf(p, id)?.role === 'controller' && !hasCanWire(p, id))
  return canNodes.filter(n => !list.some(b => b.onNet(n.id)) && !skip(n.id)).map(n =>
    finding('error', `${nameOf(p, n.id)} CAN zincirine bağlı değil (H ve L hatlarının ikisi de ${roots} kökünden ona ulaşmalı).`, [n.id]))
}

const swapped: Rule = (ctx) => {
  const { project: p, nets } = ctx
  if (!buses(ctx).list.length) return []
  const seen = new Set<number>()
  return p.wires.flatMap((w) => {
    const net = nets.of(w.from)
    if (seen.has(net)) return []
    seen.add(net)
    const kinds = nets.ports(net).map(r => defOf(p, r[0])?.ports.find(x => x.id === r[1])?.kind)
    if (!kinds.includes('can_h') || !kinds.includes('can_l')) return []
    return [finding('error', 'CAN H ve CAN L aynı hatta: kablolar ters ya da kısa devre.',
      nets.ports(net).map(r => r[0]), p.wires.filter(x => nets.of(x.from) === net).map(x => x.id))]
  })
}

const termination: Rule = (ctx) => {
  const { list, canNodes } = buses(ctx)
  const { project: p } = ctx
  return list.flatMap((b) => {
    const ends = canNodes.filter((n) => {
      const d = defOf(p, n.id)
      return b.onNet(n.id) && (d?.canTermination === 'fixed' || (d?.canTermination === 'switch' && n.termination === true))
    })
    if (ends.length === 2) return []
    const names = ends.map(n => nameOf(p, n.id)).join(', ') || 'yok'
    return [finding('error', `${nameOf(p, b.root)} CAN hattında tam 2 sonlandırma direnci olmalı (şu an ${ends.length}: ${names}).`, ends.map(n => n.id))]
  })
}

/**
 * Star topology: a junction on the H net whose removal leaves two or more downstream arms (not the one holding the controller) of two or more CAN devices each.
 * A stub to a single device (the usual WAGO splice) stays legal.
 */
const star: Rule = ctx => buses(ctx).list.flatMap((b) => {
  const { project: p, nets } = ctx
  const edges = new Map<string, Set<string>>()
  for (const w of p.wires) {
    if (nets.of(w.from) !== b.hNet) continue
    for (const [x, y] of [[w.from[0], w.to[0]], [w.to[0], w.from[0]]] as const) edges.set(x, (edges.get(x) ?? new Set()).add(y))
  }
  const isDevice = (id: string) => defOf(p, id)?.role !== 'junction'
  return p.nodes.filter(n => defOf(p, n.id)?.role === 'junction' && edges.has(n.id)).flatMap((j) => {
    const left = new Set(edges.get(j.id))
    const arms: number[] = [] // devices per arm; the arm holding the controller is the upstream trunk and is skipped
    while (left.size) {
      const start = left.values().next().value!
      const comp = new Set([start]), todo = [start]
      for (let cur = todo.pop(); cur; cur = todo.pop()) {
        for (const nx of edges.get(cur) ?? []) if (nx !== j.id && !comp.has(nx)) { comp.add(nx); todo.push(nx) }
      }
      comp.forEach(id => left.delete(id))
      if (!comp.has(b.root)) arms.push([...comp].filter(isDevice).length)
    }
    return arms.filter(c => c >= 2).length >= 2
      ? [finding('warning', `${nameOf(p, j.id)} CAN hattını birden fazla cihazlı kollara ayırıyor; CAN hattı yıldız değil, tek zincir (daisy chain) olmalı.`, [j.id])]
      : []
  })
})

/** Same device type and id on one bus. A device on no bus clashes with every bus (it may be wired to any of them). */
const duplicateIds: Rule = (ctx) => {
  const { project: p } = ctx
  const { list } = buses(ctx)
  const busOf = (id: string) => list.findIndex(b => b.onNet(id))
  const groups = new Map<string, string[]>()
  for (const n of p.nodes) if (n.canId !== undefined) groups.set(`${n.device}:${n.canId}`, [...(groups.get(`${n.device}:${n.canId}`) ?? []), n.id])
  return [...groups].flatMap(([k, ids]) => {
    const bus = ids.map(busOf)
    const clash = ids.filter((_, i) => bus.some((b, j) => j !== i && (b === bus[i] || b < 0 || bus[i]! < 0)))
    return clash.length > 1
      ? [finding('warning', `${clash.map(id => nameOf(p, id)).join(', ')} aynı CAN kimliğini (${k.split(':')[1]}) kullanıyor; aynı tür cihazların kimliği aynı hatta farklı olmalı.`, clash)]
      : []
  })
}

/** R717: a CANivore bus reaches the roboRIO only through its USB lead. */
const usbHost: Rule = ({ project: p, nets }) => p.nodes
  .filter(n => defOf(p, n.id)?.role === 'can_bridge' && hasCanWire(p, n.id) && !usbAttached(p, nets, n.id))
  .map(n => ({ ...finding('error', `${nameOf(p, n.id)} USB ucu roboRIO USB portuna bağlı değil; bu CAN hattındaki cihazlar roboRIO'ya ulaşamaz.`, [n.id]), rule: 'R717' }))

export const canRules: Rule[] = [missing, swapped, termination, star, duplicateIds, usbHost]
