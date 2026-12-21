// CAN wiring practice: WPILib/CTRE/REV docs (daisy chain, two 120 ohm terminators, H = yellow, L = green).
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import type { Project } from '../../project'
import type { Ctx, Finding, Rule } from '../validate'

const defOf = (p: Project, id: string): DeviceDef | undefined => catalog[p.nodes.find(n => n.id === id)?.device ?? '']
const nameOf = (p: Project, id: string) => {
  const n = p.nodes.find(x => x.id === id)
  return n?.label ?? (n && catalog[n.device]?.name) ?? id
}
const finding = (severity: Finding['severity'], message: string, nodeIds: string[], wireIds: string[] = []): Finding =>
  ({ severity, rule: 'iyi-uygulama', message, nodeIds: [...new Set(nodeIds)], wireIds })
const canPorts = (d: DeviceDef | undefined, kind: 'can_h' | 'can_l') => (d?.ports ?? []).filter(x => x.kind === kind)

/** The bus: nodes on the controller's CAN H net, or null when no wire touches a controller's CAN ports. */
function bus({ project: p, nets }: Ctx) {
  const ctrls = p.nodes.filter(n => defOf(p, n.id)?.role === 'controller')
  const touched = ctrls.filter(c => p.wires.some(w => [w.from, w.to].some(r => r[0] === c.id && /^can_[hl]/.test(r[1]))))
  const first = touched[0]
  if (!first) return null
  const hNet = nets.of([first.id, 'can_h']), lNet = nets.of([first.id, 'can_l'])
  const onNet = (id: string, kind: 'can_h' | 'can_l', net: number) => canPorts(defOf(p, id), kind).some(x => nets.of([id, x.id]) === net)
  const canNodes = p.nodes.filter(n => canPorts(defOf(p, n.id), 'can_h').length || canPorts(defOf(p, n.id), 'can_l').length)
  return { root: first.id, hNet, canNodes, onNet: (id: string) => onNet(id, 'can_h', hNet) && onNet(id, 'can_l', lNet) }
}

const missing: Rule = (ctx) => {
  const b = bus(ctx)
  if (!b) return []
  return b.canNodes.filter(n => !b.onNet(n.id) && defOf(ctx.project, n.id)?.role !== 'junction').map(n =>
    finding('error', `${nameOf(ctx.project, n.id)} CAN zincirine bağlı değil (H ve L hatlarının ikisi de ${nameOf(ctx.project, b.root)} kontrolcüsünden ona ulaşmalı).`, [n.id]))
}

const swapped: Rule = (ctx) => {
  const { project: p, nets } = ctx
  if (!bus(ctx)) return []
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
  const b = bus(ctx)
  if (!b) return []
  const { project: p } = ctx
  const ends = b.canNodes.filter((n) => {
    const d = defOf(p, n.id)
    return b.onNet(n.id) && (d?.canTermination === 'fixed' || (d?.canTermination === 'switch' && n.termination === true))
  })
  if (ends.length === 2) return []
  const names = ends.map(n => nameOf(p, n.id)).join(', ') || 'yok'
  return [finding('error', `CAN hattında tam 2 sonlandırma direnci olmalı (şu an ${ends.length}: ${names}).`, ends.map(n => n.id))]
}

/**
 * Star topology: a junction on the H net whose removal leaves two or more downstream arms (not the one holding the controller) of two or more CAN devices each.
 * A stub to a single device (the usual WAGO splice) stays legal.
 */
const star: Rule = (ctx) => {
  const b = bus(ctx)
  if (!b) return []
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
}

const duplicateIds: Rule = ({ project: p }) => {
  const groups = new Map<string, string[]>()
  for (const n of p.nodes) if (n.canId !== undefined) groups.set(`${n.device}:${n.canId}`, [...(groups.get(`${n.device}:${n.canId}`) ?? []), n.id])
  return [...groups].filter(([, ids]) => ids.length > 1).map(([k, ids]) =>
    finding('warning', `${ids.map(id => nameOf(p, id)).join(', ')} aynı CAN kimliğini (${k.split(':')[1]}) kullanıyor; aynı tür cihazların kimliği farklı olmalı.`, ids))
}

export const canRules: Rule[] = [missing, swapped, termination, star, duplicateIds]
