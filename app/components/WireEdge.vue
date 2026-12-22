<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { EdgeProps } from '@vue-flow/core'
import type { ShallowRef } from 'vue'
import type { Wire } from '../../shared/project'
import { route, splitLeads, toPath, toRoundedPath } from '../../shared/route'
import { WIRE_STROKE } from '../../shared/wire'
import type { Pt } from '../../shared/route'
import { CELL, wireEnd } from '../utils/wireRouter'
import type { DeviceData } from './DeviceNode.vue'

export interface WireData { wire: Wire; lane: number; selected: boolean; flagged: boolean }

const props = defineProps<EdgeProps<WireData>>()
const { screenToFlowCoordinate } = useVueFlow()
const { patchWire } = useProject()
// Routes of wires without corners, made for all wires at once by SimCanvas (see utils/wireRouter).
const routes = inject<ShallowRef<Map<string, Pt[]>>>('sim-routes')!

const kind = (n: typeof props.sourceNode, port: string) => (n.data as DeviceData).def.ports.find(p => p.id === port)?.kind
const ethernet = computed(() => kind(props.sourceNode, props.data.wire.from[1]) === 'ethernet' && kind(props.targetNode, props.data.wire.to[1]) === 'ethernet')
const width = computed(() => ethernet.value ? 5 : WIRE_STROKE[props.data.wire.awg as keyof typeof WIRE_STROKE] ?? Math.min(6, Math.max(2, 7 - props.data.wire.awg / 4)))
const color = computed(() => ethernet.value ? 'var(--color-wire-ethernet)' : `var(--color-wire-${props.data.wire.color}, var(--color-wire-white))`)

const ends = computed((old?: ReturnType<typeof wireEnd>[]) => {
  const v = [wireEnd(props.sourceNode, props.data.wire.from[1]), wireEnd(props.targetNode, props.data.wire.to[1])]
  return old && JSON.stringify(old) === JSON.stringify(v) ? old : v
})

const draft = ref<[number, number][] | null>(null)
const waypoints = computed(() => draft.value ?? props.data.wire.waypoints)
const pts = computed(() => {
  const [s, t] = ends.value as [ReturnType<typeof wireEnd>, ReturnType<typeof wireEnd>]
  const wps = waypoints.value.map(([x, y]) => ({ x: x * CELL, y: y * CELL }))
  const auto = wps.length ? undefined : routes.value.get(props.id)
  // A route made before the last drag step no longer meets the pins: the plain route stands in until the next pass.
  const fresh = auto && auto[0]!.x === s.p.x && auto[0]!.y === s.p.y && auto.at(-1)!.x === t.p.x && auto.at(-1)!.y === t.p.y
  return fresh ? auto : route(s.p, s.dir, t.p, t.dir, wps, props.data.lane)
})
const path = computed(() => toRoundedPath(line.value))
// The stretch inside each end part is drawn as a thin lead so the product image (and the pin it reaches) stays visible.
const pieces = computed(() => {
  const { leads, main } = splitLeads(line.value, ends.value[0]!.box, ends.value[1]!.box)
  return { leads: leads.filter(l => l.length > 1).map(l => toPath(l)), main: toRoundedPath(main), plugs: main.length > 1 ? [plug(main[0]!, main[1]!), plug(main.at(-1)!, main.at(-2)!)] : [] }
})
/** An Ethernet plug body at a cable end: a short block along the cable's last stretch. */
function plug(at: Pt, toward: Pt) {
  const horiz = at.y === toward.y
  return { x: at.x - (horiz ? 0 : 3.5) - (horiz && toward.x < at.x ? 7 : 0), y: at.y - (horiz ? 3.5 : 0) - (!horiz && toward.y < at.y ? 7 : 0), w: 7, h: 7 }
}

// Shaping happens on the half-cell grid (where automatic lanes run too); waypoints are stored in cells.
const snap = (v: number) => Math.round(v / (CELL / 2)) * (CELL / 2)
function flowAt(e: MouseEvent): Pt {
  return screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
}
const toCells = (q: Pt[]): [number, number][] => q.map(p => [p.x / CELL, p.y / CELL])

/**
 * The polyline without repeated or collinear points, so each straight run is one segment; a run that doubles back
 * on itself (a corner placed past a pin) is cut at its turning point instead of drawing a spur.
 */
function simplify(points: Pt[]): Pt[] {
  const out: Pt[] = []
  const same = (a: Pt, b: Pt) => a.x === b.x && a.y === b.y
  for (const p of points) {
    // Drop the last point while it lies on the straight line through its neighbour and p (collinear or doubling back).
    while (out.length >= 2) {
      const a = out.at(-2)!, q = out.at(-1)!
      if (!((a.x === q.x && q.x === p.x) || (a.y === q.y && q.y === p.y))) break
      out.pop()
    }
    if (!out.length || !same(out.at(-1)!, p)) out.push(p)
  }
  return out
}

/** The shown route's corners as editable waypoints (never none, or the wire would turn automatic again). */
function corners(points: Pt[]): Pt[] {
  const all = simplify(points)
  return all.length > 2 ? all.slice(1, -1) : [{ x: (all[0]!.x + all[1]!.x) / 2, y: all[0]!.y }]
}

/** Straight runs of the shown route; all but the two that leave the pins can be dragged sideways. */
const line = computed(() => simplify(pts.value))
const segments = computed(() => line.value.slice(1).map((b, i) => {
  const a = line.value[i]!
  return { i, a, b, horiz: a.y === b.y, movable: i > 0 && i < line.value.length - 2 }
}))
const hovered = ref<number>()

function dragSegment(k: number, e: PointerEvent) {
  const seg = segments.value.find(x => x.i === k)
  if (!seg?.movable) return
  const el = e.currentTarget as SVGElement
  el.setPointerCapture(e.pointerId)
  const base = line.value.map(p => ({ ...p }))
  const move = (ev: PointerEvent) => {
    const p = flowAt(ev)
    const next = base.map(q => ({ ...q }))
    for (const j of [k, k + 1]) {
      if (seg.horiz) next[j]!.y = snap(p.y)
      else next[j]!.x = snap(p.x)
    }
    draft.value = toCells(corners(next))
  }
  finishWith(el, move)
}

function dragCorner(i: number, e: PointerEvent) {
  const el = e.currentTarget as SVGElement
  el.setPointerCapture(e.pointerId)
  const base = props.data.wire.waypoints.map(([x, y]) => [x, y] as [number, number])
  draft.value = base
  finishWith(el, (ev) => {
    const p = flowAt(ev)
    const next = [...base]
    next[i] = [snap(p.x) / CELL, snap(p.y) / CELL]
    draft.value = next
  })
}

/** Follows the pointer until it is released (one undo step) or lost (nothing changes). */
function finishWith(el: SVGElement, move: (ev: PointerEvent) => void) {
  const finish = (commit: boolean) => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    el.removeEventListener('lostpointercapture', cancel)
    const d = draft.value
    draft.value = null
    if (commit && d && JSON.stringify(d) !== JSON.stringify(props.data.wire.waypoints)) patchWire(props.id, { waypoints: d })
  }
  const up = () => finish(true)
  const cancel = () => finish(false)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  el.addEventListener('lostpointercapture', cancel)
}

/** Double-click on a segment: a new corner there, on the line, ready to drag (the shape does not change). */
function addCorner(k: number, e: MouseEvent) {
  const seg = segments.value.find(x => x.i === k)
  if (!seg) return
  const p = flowAt(e)
  const at = seg.horiz ? { x: snap(p.x), y: seg.a.y } : { x: seg.a.x, y: snap(p.y) }
  const shown = line.value
  const inner = corners(shown)
  // Corners up to this segment stay before the new one.
  const before = inner.filter(q => shown.findIndex(s => s.x === q.x && s.y === q.y) <= k).length
  patchWire(props.id, { waypoints: toCells([...inner.slice(0, before), at, ...inner.slice(before)]) })
}

function removeCorner(i: number) {
  patchWire(props.id, { waypoints: props.data.wire.waypoints.filter((_, j) => j !== i) })
}

</script>

<template>
  <g>
    <path v-if="data.selected" :d="path" pointer-events="none" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 5" stroke-opacity="0.45" stroke-linejoin="round" />
    <path v-if="data.flagged" :d="path" pointer-events="none" fill="none" stroke="var(--elf-destructive)" :stroke-width="width + 6" stroke-dasharray="5 4" stroke-linejoin="round" />
    <!-- A canvas-coloured band under the wire: where it crosses a wire drawn before it, that wire shows a gap. -->
    <path :d="pieces.main" pointer-events="none" fill="none" stroke="var(--elf-card)" :stroke-width="width + 6" stroke-linejoin="round" />
    <!-- Casing keeps a wire visible when its colour is close to the canvas (black on dark, white on light). -->
    <path :d="pieces.main" pointer-events="none" fill="none" stroke="var(--color-wire-casing, var(--elf-input))" :stroke-width="width + 3" stroke-linejoin="round" stroke-linecap="round" />
    <path :d="pieces.main" pointer-events="none" fill="none" :stroke="color" :stroke-width="width" stroke-linejoin="round" stroke-linecap="round" />
    <template v-if="ethernet">
      <path :d="pieces.main" pointer-events="none" fill="none" stroke="var(--color-wire-ethernet-core)" stroke-width="1" stroke-linejoin="round" />
      <rect v-for="(r, i) in pieces.plugs" :key="`p${i}`" :x="r.x" :y="r.y" :width="r.w" :height="r.h" pointer-events="none" fill="var(--color-wire-ethernet)" stroke="var(--color-wire-casing, var(--elf-input))" stroke-width="1" />
    </template>
    <path v-for="(d, i) in pieces.leads" :key="i" :d="d" pointer-events="none" fill="none" :stroke="color" stroke-width="1.5" stroke-linejoin="round" />
    <!-- Wires sit above nodes; the shared clip punches a hole at every pin so a pin always wins the pointer. -->
    <path :d="path" clip-path="url(#sim-pin-holes)" fill="none" stroke="transparent" stroke-width="9" class="vue-flow__edge-interaction cursor-pointer" />
    <!-- Each segment between the two pin stubs can be dragged sideways; it lights up under the pointer. -->
    <line
      v-for="sg in segments"
      :key="`s${sg.i}`"
      :x1="sg.a.x"
      :y1="sg.a.y"
      :x2="sg.b.x"
      :y2="sg.b.y"
      clip-path="url(#sim-pin-holes)"
      :stroke="hovered === sg.i && sg.movable ? 'var(--elf-primary)' : 'transparent'"
      stroke-opacity="0.5"
      :stroke-width="Math.max(9, width + 6)"
      :class="sg.movable ? ['nodrag nopan', sg.horiz ? 'cursor-ns-resize' : 'cursor-ew-resize'] : 'cursor-pointer'"
      style="pointer-events: stroke"
      @pointerenter="hovered = sg.i"
      @pointerleave="hovered = undefined"
      @pointerdown="sg.movable && ($event.stopPropagation(), dragSegment(sg.i, $event))"
      @dblclick.stop="addCorner(sg.i, $event)"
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
