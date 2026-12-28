import type { GraphNode } from '@vue-flow/core'
import type { Ref } from 'vue'
import { portPosition } from '../../shared/project'
import type { Project } from '../../shared/project'
import { carried, dragOffset, moveHits } from '../../shared/reroute'
import type { BoxOf } from '../../shared/reroute'
import { autoRoute, portDir, route } from '../../shared/route'
import { layoutOrder } from '../../shared/routeAll'
import type { Pt, RouteEnd } from '../../shared/route'
import type { DeviceData } from '../components/DeviceNode.vue'

export const CELL = 16
export type WireEnd = RouteEnd & { dir: Pt }
export type { BoxOf }

// Pin offsets (px) inside the turned body, per device and rotation: wireEnd runs for every wire on every drag step.
const offsets = new Map<string, { id: string; x: number; y: number }[]>()
function pinOffsets(def: DeviceData['def'], node: DeviceData['node']) {
  const key = `${def.id}:${node.rotation}`
  let v = offsets.get(key)
  if (!v) {
    v = def.ports.map((q) => { const r = portPosition({ ...node, x: 0, y: 0 }, def, q.id); return { id: q.id, x: r.x * CELL, y: r.y * CELL } })
    offsets.set(key, v)
  }
  return v
}

/**
 * Live port centre, outward direction, body box and the part's other pins of a node Vue Flow is showing: follows the
 * node while it is dragged, before the store hears about the move.
 */
export function wireEnd(n: GraphNode, portId: string): WireEnd {
  const { node, def } = n.data as DeviceData
  const turned = node.rotation === 90 || node.rotation === 270
  const [w, h] = turned ? [def.height, def.width] : [def.width, def.height]
  const { x, y } = n.computedPosition
  const all = pinOffsets(def, node)
  const me = all.find(q => q.id === portId) ?? { x: 0, y: 0 }
  return {
    p: { x: x + me.x, y: y + me.y },
    dir: portDir({ x: me.x / CELL, y: me.y / CELL }, w, h),
    box: { x, y, w: w * CELL, h: h * CELL },
    pins: all.filter(q => q.id !== portId).map(q => ({ x: x + q.x, y: y + q.y })),
  }
}

const BUDGET = 12 // ms of routing per task, so a drag or a drop never freezes the page

/**
 * Routes every wire without corners around the parts, in project order: each one pays to run on top of or across the
 * routes before it (wires with corners count first), so parallel wires take neighbouring lanes. Work is split into
 * tasks of about BUDGET ms; while it runs, a wire keeps its previous route. While parts are dragged only the wires
 * touching a moved part are re-routed (against everyone else's current route), and none at all while `held`; the drop
 * gets its own pass.
 */
export function useWireRouter(project: Ref<Project>, boxes: Ref<BoxOf[]>, findNode: (id: string) => GraphNode | undefined, held: Ref<boolean>) {
  const routes = shallowRef(new Map<string, Pt[]>())
  let gen = 0

  /** Ends of every wire at the nodes' live positions, keyed by wire id; undefined while a node is not rendered yet. */
  const ends = computed(() => new Map(project.value.wires.map((w) => {
    const a = findNode(w.from[0]), b = findNode(w.to[0])
    return [w.id, a && b ? [wireEnd(a, w.from[1]), wireEnd(b, w.to[1])] as const : undefined]
  })))

  const fixed = (w: Project['wires'][number], e: readonly [WireEnd, WireEnd]) => {
    const home = (id: string) => boxes.value.find(b => b.id === id)
    const d = dragOffset(e[0].box, home(w.from[0]), e[1].box, home(w.to[0]))
    return route(e[0].p, e[0].dir, e[1].p, e[1].dir, w.waypoints.map(([x, y]) => ({ x: x * CELL + d.x, y: y * CELL + d.y })))
  }

  function run(only?: Set<string>) {
    const my = ++gen
    // Virtual wires have no path (WireBody draws their stubs), so they take no lane either.
    const wires = project.value.wires.filter(w => !w.virtual)
    const e = ends.value
    const next = new Map(routes.value)
    const taken: Pt[][] = []
    for (const w of wires) {
      const we = e.get(w.id)
      if (we && w.waypoints.length) { const r = fixed(w, we); next.set(w.id, r); taken.push(r) }
    }
    // A partial pass routes the moved wires against everyone else's current route; a full pass rebuilds in order.
    // Wires leaving a part by one edge go in the order that nests them (see layoutOrder).
    const open = wires.filter(w => !w.waypoints.length && e.get(w.id) && (!only || only.has(w.id))).filter((w) => {
      if (!only) return true
      const [s, t] = e.get(w.id)!
      const old = next.get(w.id), moved = carried(old, s.p, t.p)
      // Both pins moved together: the route travels with them, shape kept.
      if (moved && moved !== old) { next.set(w.id, moved); return false }
      // Attached at once, so a wire this drag step has no time to route never hangs off its pin.
      if (!moved) next.set(w.id, route(s.p, s.dir, t.p, t.dir))
      return true
    })
    const todo = layoutOrder(open, w => e.get(w.id)!, w => w.from[0])
    const waiting = new Set(todo.map(w => w.id))
    if (only) for (const w of wires) if (!w.waypoints.length && !waiting.has(w.id) && next.get(w.id)) taken.push(next.get(w.id)!)
    let i = 0
    const step = () => {
      if (my !== gen) return
      const t0 = performance.now()
      while (i < todo.length && performance.now() - t0 < BUDGET) {
        const w = todo[i++]!
        const [s, t] = e.get(w.id)!
        const others = boxes.value.filter(b => b.id !== w.from[0] && b.id !== w.to[0])
        const r = autoRoute(s, t, others, taken) ?? route(s.p, s.dir, t.p, t.dir)
        next.set(w.id, r)
        taken.push(r)
      }
      const drawn = new Set(wires.map(w => w.id))
      for (const id of [...next.keys()]) if (!e.has(id) || !drawn.has(id)) next.delete(id)
      routes.value = new Map(next)
      if (i < todo.length) setTimeout(step)
    }
    step()
  }

  // A drag on a touch device that routing is sitting out (see below).
  const parked = ref(false)

  // Parts only moved or turned (a drop, a zone or group move, its undo): just the wires moveHits names, so the rest of
  // the drawing stays where it was. Anything else (a wire drawn, deleted, reshaped, a part added): full pass.
  // Live drag step (below): only the wires of the moved parts.
  watch([() => project.value.wires, boxes], ([wires, now], [oldWires, before]) => {
    if (wires === oldWires && now === before) return
    // A drag that routing sat out: routes whose two pins travelled together move with them, so moveHits sees them there.
    if (parked.value) {
      for (const [id, r] of routes.value) {
        const we = ends.value.get(id)
        const at = we && carried(r, we[0].p, we[1].p)
        if (at) routes.value.set(id, at)
      }
    }
    const hit = before ? moveHits(oldWires!, wires, before, now, routes.value, CELL) : null
    if (!hit) return nextTick(() => run())
    nextTick(() => run(hit))
  }, { immediate: true })
  let last = new Map<string, string>()
  const keys = (e: typeof ends.value) => new Map([...e].map(([id, we]) => [id, we ? `${we[0].p.x},${we[0].p.y},${we[1].p.x},${we[1].p.y}` : '']))
  // While `held` (a part drag on a touch device) nothing is routed: WireBody stretches the moving wires, and the drop's
  // own pass above lays them out. Routing resumes a task after the release: Vue Flow's positions have settled by then,
  // and reading them earlier would count the drop as one more step and re-route the wires that travelled rigidly.
  watch(held, (h) => {
    if (h) parked.value = true
    else setTimeout(() => {
      if (held.value) return
      last = keys(ends.value)
      parked.value = false
    })
  })
  watch(() => (held.value || parked.value ? undefined : ends.value), (e) => {
    if (!e) return
    const moved = new Set<string>()
    const now = keys(e)
    for (const [id, key] of now) if (last.get(id) !== key) moved.add(id)
    // A wire that just got its ends (nodes rendered, a part added) needs the full pass.
    const appeared = [...moved].some(id => !last.get(id))
    last = now
    if (appeared) run()
    else if (moved.size) run(moved)
  })

  /** Remembers the drawn routes; the returned call puts them back after a cancelled drag, stopping any pass under way. */
  function snapshot() {
    const kept = routes.value, seen = last
    return () => {
      gen++
      routes.value = kept
      last = seen
    }
  }

  return { routes, snapshot }
}
