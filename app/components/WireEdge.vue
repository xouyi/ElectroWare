<script lang="ts">
// Shared by every wire. Going around parts costs ~1-10 ms a wire, so one task (a drag step, a drop) routes at most
// this much; the rest keep their last route (or the plain one if their ends moved) and are retried in the next task.
const BUDGET = 10
const retry = ref(0)
let spent = 0
let queued = false
let deferred = false
function budgeted<T>(fn: () => T): T | undefined {
  if (!queued) {
    queued = true
    setTimeout(() => {
      queued = false
      spent = 0
      if (deferred) { deferred = false; retry.value++ }
    })
  }
  if (spent >= BUDGET) { deferred = true; return undefined }
  const t0 = performance.now()
  const v = fn()
  spent += performance.now() - t0
  return v
}
</script>

<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { EdgeProps, GraphNode } from '@vue-flow/core'
import { portPosition } from '../../shared/project'
import type { Wire } from '../../shared/project'
import { autoRoute, portDir, route, splitLeads, toPath } from '../../shared/route'
import { WIRE_STROKE } from '../../shared/wire'
import type { Box, Pt } from '../../shared/route'
import type { DeviceData } from './DeviceNode.vue'

/** `boxes`: every part body (canvas px) at its stored position, one shared array for all wires. */
export interface WireData { wire: Wire; lane: number; selected: boolean; flagged: boolean; boxes: (Box & { id: string })[] }

const props = defineProps<EdgeProps<WireData>>()
const { screenToFlowCoordinate } = useVueFlow()
const { patchWire } = useProject()

const CELL = 16
const width = computed(() => WIRE_STROKE[props.data.wire.awg as keyof typeof WIRE_STROKE] ?? Math.min(6, Math.max(2, 7 - props.data.wire.awg / 4)))
const color = computed(() => `var(--color-wire-${props.data.wire.color}, var(--color-wire-white))`)

/**
 * Live port centre, outward direction, body box and the part's other pins: follows the node while Vue Flow drags
 * it, before the store hears about the move.
 */
function end(n: GraphNode, portId: string) {
  const { node, def } = n.data as DeviceData
  const turned = node.rotation === 90 || node.rotation === 270
  const [w, h] = turned ? [def.height, def.width] : [def.width, def.height]
  const { x, y } = n.computedPosition
  const at = (id: string) => {
    const r = portPosition({ ...node, x: 0, y: 0 }, def, id)
    return { x: x + r.x * CELL, y: y + r.y * CELL }
  }
  const rel = portPosition({ ...node, x: 0, y: 0 }, def, portId)
  return { p: at(portId), dir: portDir(rel, w, h), box: { x, y, w: w * CELL, h: h * CELL }, pins: def.ports.filter(q => q.id !== portId).map(q => at(q.id)) }
}

// Routing is the costly part: these keep their previous value when nothing changed, so re-renders (selection,
// findings) do not re-route every wire.
const ends = computed((old?: ReturnType<typeof end>[]) => {
  const v = [end(props.sourceNode, props.data.wire.from[1]), end(props.targetNode, props.data.wire.to[1])]
  return old && JSON.stringify(old) === JSON.stringify(v) ? old : v
})
const others = computed((old?: Box[]) => {
  const v = props.data.boxes.filter(b => b.id !== props.source && b.id !== props.target)
  return old?.length === v.length && v.every((b, i) => b === old[i]) ? old : v
})
const lane = computed(() => props.data.lane)

const draft = ref<[number, number][] | null>(null)
const waypoints = computed(() => draft.value ?? props.data.wire.waypoints)
const ctrl = computed<Pt[]>(() => [
  ends.value[0]!.p,
  ...waypoints.value.map(([x, y]) => ({ x: x * CELL, y: y * CELL })),
  ends.value[1]!.p,
])
// Last route around the parts and the inputs it was made from (compared by identity: the computeds above keep them).
let memo: { key: unknown[]; pts: Pt[] | null } | undefined
const pts = computed(() => {
  void retry.value
  const [s, t] = ends.value as [ReturnType<typeof end>, ReturnType<typeof end>]
  const wps = waypoints.value.map(([x, y]) => ({ x: x * CELL, y: y * CELL }))
  const plain = () => route(s.p, s.dir, t.p, t.dir, wps, lane.value)
  // Without corners of its own a wire goes around every part; if no free path exists, the plain route stands.
  if (wps.length) return plain()
  const key = [s, t, others.value, lane.value]
  if (!memo || key.some((k, i) => k !== memo!.key[i])) {
    const next = budgeted(() => autoRoute(s, t, others.value, lane.value))
    if (next !== undefined) memo = { key, pts: next }
    // Out of time this task: a route whose ends have not moved stays as it was until the retry.
    else if (!memo || memo.key[0] !== s || memo.key[1] !== t) return plain()
  }
  return memo.pts ?? plain()
})
const path = computed(() => toPath(pts.value))
// The stretch inside each end part is drawn as a thin lead so the product image (and the pin it reaches) stays visible.
const pieces = computed(() => {
  const { leads, main } = splitLeads(pts.value, ends.value[0]!.box, ends.value[1]!.box)
  return { leads: leads.filter(l => l.length > 1).map(toPath), main: toPath(main) }
})
function cellAt(e: MouseEvent): [number, number] {
  const p = screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
  return [Math.round(p.x / CELL), Math.round(p.y / CELL)]
}

function addCorner(e: MouseEvent) {
  const [cx, cy] = cellAt(e)
  const px = cx * CELL, py = cy * CELL
  const c = ctrl.value
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < c.length - 1; i++) {
    const a = c[i]!, b = c[i + 1]!
    const dx = b.x - a.x, dy = b.y - a.y
    const t = dx || dy ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy))) : 0
    const d = Math.hypot(a.x + t * dx - px, a.y + t * dy - py)
    if (d < bestD) { bestD = d; best = i }
  }
  const next = [...props.data.wire.waypoints]
  next.splice(best, 0, [cx, cy])
  patchWire(props.id, { waypoints: next })
}

function removeCorner(i: number) {
  patchWire(props.id, { waypoints: props.data.wire.waypoints.filter((_, j) => j !== i) })
}

function dragCorner(i: number, e: PointerEvent) {
  const el = e.currentTarget as SVGElement
  el.setPointerCapture(e.pointerId)
  draft.value = props.data.wire.waypoints.map(([x, y]) => [x, y])
  const move = (ev: PointerEvent) => {
    const next = [...draft.value!]
    next[i] = cellAt(ev)
    draft.value = next
  }
  const finish = (commit: boolean) => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    el.removeEventListener('lostpointercapture', cancel)
    const d = draft.value
    draft.value = null
    if (commit && d?.some(([x, y], j) => x !== props.data.wire.waypoints[j]![0] || y !== props.data.wire.waypoints[j]![1]))
      patchWire(props.id, { waypoints: d })
  }
  const up = () => finish(true)
  // A cancelled pointer (or a capture lost without pointerup) drops the draft instead of leaving the corner stuck.
  const cancel = () => finish(false)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  el.addEventListener('lostpointercapture', cancel)
}
</script>

<template>
  <g>
    <path v-if="data.selected" :d="path" pointer-events="none" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 5" stroke-opacity="0.45" stroke-linejoin="round" />
    <path v-if="data.flagged" :d="path" pointer-events="none" fill="none" stroke="var(--elf-destructive)" :stroke-width="width + 6" stroke-dasharray="5 4" stroke-linejoin="round" />
    <!-- Casing keeps a wire visible when its colour matches the canvas (black on dark, white on light). -->
    <path :d="pieces.main" pointer-events="none" fill="none" stroke="var(--elf-input)" :stroke-width="width + 1.5" stroke-linejoin="round" stroke-linecap="round" />
    <path :d="pieces.main" pointer-events="none" fill="none" :stroke="color" :stroke-width="width" stroke-linejoin="round" stroke-linecap="round" />
    <path v-for="(d, i) in pieces.leads" :key="i" :d="d" pointer-events="none" fill="none" :stroke="color" stroke-width="1.5" stroke-linejoin="round" />
    <!-- Wires sit above nodes; the shared clip punches a hole at every pin so a pin always wins the pointer. -->
    <path
      :d="path"
      clip-path="url(#sim-pin-holes)"
      fill="none"
      stroke="transparent"
      stroke-width="9"
      class="vue-flow__edge-interaction cursor-pointer"
      @dblclick.stop="addCorner"
    />
    <template v-if="data.selected">
      <rect
        v-for="([x, y], i) in waypoints"
        :key="i"
        :x="x * CELL - 4"
        :y="y * CELL - 4"
        width="8"
        height="8"
        fill="var(--elf-background)"
        stroke="var(--elf-primary)"
        stroke-width="1.5"
        class="nodrag nopan cursor-move"
        style="pointer-events: all"
        @pointerdown.stop="dragCorner(i, $event)"
        @dblclick.stop="removeCorner(i)"
      />
    </template>
  </g>
</template>
