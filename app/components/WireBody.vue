<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { GraphNode } from '@vue-flow/core'
import type { ComputedRef, ShallowRef } from 'vue'
import type { Wire } from '../../shared/project'
import { carried, dragOffset } from '../../shared/reroute'
import { route, splitLeads, toPath, toRoundedPath } from '../../shared/route'
import { WIRE_STROKE } from '../../shared/wire'
import { chain, movable, moveCorner, moveSegment, pointOnRun, simplify, turns, withCorner } from '../../shared/wireEdit'
import { wireInfo } from '../../shared/wireInfo'
import type { Pt } from '../../shared/route'
import { CELL, wireEnd } from '../utils/wireRouter'
import { useFlowPoint } from '../utils/flowPoint'
import { CANCEL_DRAG } from '../utils/pointerFollow'
import { TAG_MIN_ZOOM } from '../../shared/virtual'
import type { Tag } from '../../shared/virtual'
import type { DeviceData } from './DeviceNode.vue'
import VirtualWire from './VirtualWire.vue'

export interface WireData { wire: Wire; isoLine?: boolean; lane: number; selected: boolean; flagged: boolean; highlighted: boolean; dimmed?: number; current: boolean; done: boolean; callout?: string }

// Drawn by WireEdge with only these props: Vue Flow hands every edge a fresh `events` object on each render, which would
// re-render all wires whenever any part moves.
const props = defineProps<{ id: string; data: WireData; sourceNode: GraphNode; targetNode: GraphNode }>()
const { viewport, dimensions } = useVueFlow()
const { project, selection, patchWire } = useProject()
// Routes of wires without corners, made for all wires at once by SimCanvas (see utils/wireRouter).
const routes = inject<ShallowRef<Map<string, Pt[]>>>('sim-routes')!
// Pulling an end off its pin (SimCanvas drags it to another pin or onto a wire).
const dragEnd = inject<(wireId: string, end: 'from' | 'to', e: PointerEvent) => void>('sim-end-drag')!
// A virtual wire's stubs and tags (laid out by SimCanvas); it has no path to shape.
const tags = inject<ComputedRef<Map<string, [Tag & { text: string }, Tag & { text: string }]>>>('sim-tags')!
const stubs = computed(() => (props.data.wire.virtual ? tags.value.get(props.id) : undefined))
const plugEnds = computed(() => [{ end: 'from' as const, p: ends.value[0]!.p }, { end: 'to' as const, p: ends.value[1]!.p }])

const kind = (n: typeof props.sourceNode, port: string) => (n.data as DeviceData).def.ports.find(p => p.id === port)?.kind
const ethernet = computed(() => kind(props.sourceNode, props.data.wire.from[1]) === 'ethernet' && kind(props.targetNode, props.data.wire.to[1]) === 'ethernet')
const base = computed(() => ethernet.value ? 5 : WIRE_STROKE[props.data.wire.awg as keyof typeof WIRE_STROKE] ?? Math.min(6, Math.max(2, 7 - props.data.wire.awg / 4)))
// The wire the guide is on is drawn a little thicker than the rest.
const width = computed(() => base.value + (props.data.current ? 2 : 0))
const color = computed(() => ethernet.value ? 'var(--color-wire-ethernet)' : `var(--color-wire-${props.data.wire.color}, var(--color-wire-white))`)

const ends = computed((old?: ReturnType<typeof wireEnd>[]) => {
  const v = [wireEnd(props.sourceNode, props.data.wire.from[1]), wireEnd(props.targetNode, props.data.wire.to[1])]
  return old && JSON.stringify(old) === JSON.stringify(v) ? old : v
})

const draft = ref<[number, number][] | null>(null)
const waypoints = computed(() => draft.value ?? props.data.wire.waypoints)
// Hand corners as drawn: they travel with a drag that carries both end parts, before the drop saves them there.
const home = (n: GraphNode) => { const { node } = n.data as DeviceData; return { x: node.x * CELL, y: node.y * CELL } }
const kept = computed(() => {
  const d = dragOffset(ends.value[0]!.box, home(props.sourceNode), ends.value[1]!.box, home(props.targetNode))
  return waypoints.value.map(([x, y]) => ({ x: x * CELL + d.x, y: y * CELL + d.y }))
})
const pts = computed(() => {
  const [s, t] = ends.value as [ReturnType<typeof wireEnd>, ReturnType<typeof wireEnd>]
  const wps = kept.value
  const auto = wps.length ? undefined : routes.value.get(props.id)
  // A route made before the last drag step no longer meets the pins: it travels along if both pins moved alike, else
  // the plain route stands in until the next pass.
  const fresh = auto && auto[0]!.x === s.p.x && auto[0]!.y === s.p.y && auto.at(-1)!.x === t.p.x && auto.at(-1)!.y === t.p.y
  return fresh ? auto : carried(auto, s.p, t.p) ?? route(s.p, s.dir, t.p, t.dir, wps, props.data.lane)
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
const flowAt = useFlowPoint()
const toCells = (q: Pt[]): [number, number][] => q.map(p => [p.x / CELL, p.y / CELL])

/** The shown route with its two pin stubs kept, so even a straight wire has a run between them that can be grabbed. */
const line = computed(() => simplify(pts.value))
// Stored corners stay in the chain even on a straight line, so a corner just added by double-click splits its run.
const f = computed(() => chain(pts.value, kept.value))
const segments = computed(() => f.value.slice(1).map((b, i) => {
  const a = f.value[i]!
  return { i, a, b, horiz: a.y === b.y, movable: movable(f.value, i) }
}))
const handles = computed(() => ({
  corners: f.value.flatMap((p, i) => (i > 0 && i < f.value.length - 1 && (turns(f.value).includes(i) || kept.value.some(k => k.x === p.x && k.y === p.y)) ? [{ i, p }] : [])),
  mids: segments.value.filter(sg => sg.movable && sg.i > 0 && sg.i < f.value.length - 2 && Math.hypot(sg.b.x - sg.a.x, sg.b.y - sg.a.y) >= 10)
    .map(sg => ({ i: sg.i, horiz: sg.horiz, p: { x: (sg.a.x + sg.b.x) / 2, y: (sg.a.y + sg.b.y) / 2 } })),
}))
const hovered = ref<number>()
/** The point halfway along the drawn route (where the guide's tag and the done mark sit). */
const mid = computed(() => {
  // A virtual wire: the guide's tag and the done mark sit in its first tag, or at the stub's end when tags are hidden.
  if (stubs.value) {
    const { rect: r, points } = stubs.value[0]
    return viewport.value.zoom < TAG_MIN_ZOOM ? points[3] : { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  }
  const q = line.value
  const len = q.slice(1).map((b, i) => Math.hypot(b.x - q[i]!.x, b.y - q[i]!.y))
  let half = len.reduce((a, b) => a + b, 0) / 2
  for (let i = 0; i < len.length; i++) {
    if (half <= len[i]! || i === len.length - 1) {
      const t = len[i]! ? Math.min(1, half / len[i]!) : 0
      return { x: q[i]!.x + (q[i + 1]!.x - q[i]!.x) * t, y: q[i]!.y + (q[i + 1]!.y - q[i]!.y) * t }
    }
    half -= len[i]!
  }
  return q[0]!
})
const z = computed(() => viewport.value.zoom)
// The tag opens up and to the right of the wire; near the right or top edge of the view it flips so it stays on screen.
const tag = computed(() => {
  const sx = mid.value.x * z.value + viewport.value.x, sy = mid.value.y * z.value + viewport.value.y
  return { left: sx + 340 > dimensions.value.width, below: sy < 110 }
})
// Filled when the pointer comes onto the wire: computed for every wire it re-ran on every edit of the project.
const tip = ref<string>()
const loadTip = () => { tip.value = wireInfo(project.value, props.id, false, uiLang.value)?.summary }

/** A drag starts by selecting the wire, so its handles show; the shape is committed on release. */
function startDrag(e: PointerEvent, shape: (base: Pt[], to: Pt) => Pt[]) {
  selection.value = { wireId: props.id }
  const el = e.currentTarget as SVGElement
  el.setPointerCapture(e.pointerId)
  const base = f.value.map(p => ({ ...p }))
  finishWith(el, (ev) => {
    const p = flowAt(ev)
    draft.value = toCells(shape(base, { x: snap(p.x), y: snap(p.y) }))
  })
}
const dragSegment = (k: number, e: PointerEvent) => startDrag(e, (base, to) => moveSegment(base, k, to))
// A corner added on a straight line has no turn to move yet: dragging it moves the run after it into a step.
const dragCorner = (i: number, e: PointerEvent) => (turns(f.value).includes(i) ? startDrag(e, (base, to) => moveCorner(base, i, to)) : dragSegment(i, e))

/** Follows the pointer until it is released (one undo step) or lost (nothing changes). */
function finishWith(el: SVGElement, move: (ev: PointerEvent) => void) {
  const finish = (commit: boolean) => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    el.removeEventListener('lostpointercapture', cancel)
    window.removeEventListener(CANCEL_DRAG, cancel)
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
  window.addEventListener(CANCEL_DRAG, cancel)
}

/** Double-click on a run: a new corner there, on the line, ready to drag (the shape does not change). */
function addCorner(k: number, e: MouseEvent) {
  const seg = segments.value.find(x => x.i === k)
  if (!seg) return
  patchWire(props.id, { waypoints: toCells(withCorner(f.value, k, pointOnRun(f.value, k, flowAt(e), snap))) })
}

function removeCorner(i: number) {
  patchWire(props.id, { waypoints: toCells(f.value.slice(1, -1).filter((_, j) => j !== i - 1)) })
}

</script>

<template>
  <!-- While the guide is open, wires outside the current step fade back (exportDiagram undoes it via data-dim). -->
  <g :opacity="data.dimmed" :data-dim="data.dimmed ? true : undefined">
    <VirtualWire v-if="data.wire.virtual" :id="id" :data="data" :stubs="stubs" :color="color" :width="width" :ends="[ends[0]!.p, ends[1]!.p]" @hover="loadTip" :tip="tip" />
    <template v-else>
    <!-- A canvas-coloured band under the wire and its highlights (which it would otherwise paint over): where it crosses a wire drawn before it, that wire shows a gap. -->
    <path :d="pieces.main" pointer-events="none" fill="none" stroke="var(--elf-card)" :stroke-width="width + 6" stroke-linejoin="round" />
    <path v-if="data.selected" data-export-skip :d="path" pointer-events="none" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 5" stroke-opacity="0.45" stroke-linejoin="round" />
    <path v-if="data.current" data-export-skip class="sim-glow" :d="path" pointer-events="none" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 14" stroke-linejoin="round" />
    <path v-if="data.highlighted && !data.current" data-export-skip :d="path" pointer-events="none" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 8" stroke-opacity="0.45" stroke-linejoin="round" />
    <path v-if="data.current" data-export-skip :d="path" pointer-events="none" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 6" stroke-opacity="0.9" stroke-linejoin="round" />
    <path v-if="data.flagged" data-export-skip :d="path" pointer-events="none" fill="none" stroke="var(--elf-destructive)" :stroke-width="width + 6" stroke-dasharray="5 4" stroke-linejoin="round" />
    <!-- Casing keeps a wire visible when its colour is close to the canvas (black on dark, white on light). -->
    <path :d="pieces.main" pointer-events="none" fill="none" stroke="var(--color-wire-casing, var(--elf-input))" :stroke-width="width + 3" stroke-linejoin="round" stroke-linecap="round" />
    <path :d="pieces.main" pointer-events="none" fill="none" :stroke="color" :stroke-width="width" stroke-linejoin="round" stroke-linecap="round" />
    <template v-if="ethernet">
      <path :d="pieces.main" pointer-events="none" fill="none" stroke="var(--color-wire-ethernet-core)" stroke-width="1" stroke-linejoin="round" />
      <rect v-for="(r, i) in pieces.plugs" :key="`p${i}`" :x="r.x" :y="r.y" :width="r.w" :height="r.h" pointer-events="none" fill="var(--color-wire-ethernet)" stroke="var(--color-wire-casing, var(--elf-input))" stroke-width="1" />
    </template>
    <path v-for="(d, i) in pieces.leads" :key="i" :d="d" pointer-events="none" fill="none" :stroke="color" stroke-width="1.5" stroke-linejoin="round" />
    <!-- Wires sit above nodes; the shared clip punches a hole at every pin so a pin always wins the pointer. -->
    <path data-export-skip :d="path" clip-path="url(#sim-pin-holes)" fill="none" stroke="transparent" stroke-width="12" class="vue-flow__edge-interaction cursor-pointer" @pointerenter="loadTip"><title v-if="tip">{{ tip }}</title></path>
    <!-- Each run between the two pin stubs can be dragged sideways; it lights up under the pointer. -->
    <line
      v-for="sg in segments"
      data-export-skip
      :key="`s${sg.i}`"
      :x1="sg.a.x"
      :y1="sg.a.y"
      :x2="sg.b.x"
      :y2="sg.b.y"
      clip-path="url(#sim-pin-holes)"
      :stroke="hovered === sg.i && sg.movable ? 'var(--elf-primary)' : 'transparent'"
      stroke-opacity="0.5"
      :stroke-width="Math.max(12, width + 6)"
      :class="sg.movable ? ['nodrag nopan', sg.horiz ? 'cursor-ns-resize' : 'cursor-ew-resize'] : 'cursor-pointer'"
      style="pointer-events: stroke"
      @pointerenter="hovered = sg.i; loadTip()"
      @pointerleave="hovered = undefined"
      @pointerdown="sg.movable && ($event.stopPropagation(), dragSegment(sg.i, $event))"
      @dblclick.stop="addCorner(sg.i, $event)"
    ><title v-if="tip">{{ tip }}</title></line>
    </template>
    <!-- The two ends of the chosen wire: drag one onto another pin or onto a wire. -->
    <template v-if="selection.wireId === id">
      <rect
        v-for="x in plugEnds"
        :key="x.end"
        data-export-skip
        :data-end="x.end"
        :x="x.p.x - 5"
        :y="x.p.y - 5"
        width="10"
        height="10"
        fill="var(--elf-primary)"
        stroke="var(--elf-background)"
        stroke-width="2"
        class="nodrag nopan cursor-grab"
        style="pointer-events: all"
        @pointerdown.stop="dragEnd(id, x.end, $event)"
      />
    </template>
    <template v-if="data.selected && !data.wire.virtual">
      <!-- Midpoint of every movable run: a small solid square. -->
      <rect
        v-for="m in handles.mids"
        data-export-skip
        :key="`m${m.i}`"
        :x="m.p.x - 4"
        :y="m.p.y - 4"
        width="8"
        height="8"
        fill="var(--elf-primary)"
        stroke="var(--elf-background)"
        stroke-width="1"
        class="nodrag nopan"
        :class="m.horiz ? 'cursor-ns-resize' : 'cursor-ew-resize'"
        style="pointer-events: all"
        @pointerdown.stop="dragSegment(m.i, $event)"
      />
      <!-- Every corner: a hollow square. -->
      <rect
        v-for="c in handles.corners"
        data-export-skip
        :key="`c${c.i}`"
        :x="c.p.x - 5"
        :y="c.p.y - 5"
        width="10"
        height="10"
        fill="var(--elf-background)"
        stroke="var(--elf-primary)"
        stroke-width="2"
        class="nodrag nopan cursor-move"
        style="pointer-events: all"
        @pointerdown.stop="dragCorner(c.i, $event)"
        @dblclick.stop="removeCorner(c.i)"
      />
    </template>
    <!-- Done: a small green tick on the wire. -->
    <g v-if="data.done && !data.current" data-export-skip pointer-events="none" :transform="`translate(${mid.x} ${mid.y}) scale(${1 / z})`">
      <circle r="7" fill="var(--elf-card)" stroke="var(--elf-success)" stroke-width="1.5" />
      <path d="M-3.5 0 L-1 2.8 L3.5 -2.8" fill="none" stroke="var(--elf-success)" stroke-width="1.8" />
    </g>
    <!-- Guide tag: counter-scaled so it reads at any zoom, with a leader to the middle of the wire. -->
    <g v-if="data.current && data.callout" data-export-skip pointer-events="none" :transform="`translate(${mid.x} ${mid.y}) scale(${1 / z})`">
      <line x1="0" y1="0" :x2="tag.left ? -26 : 26" :y2="tag.below ? 26 : -26" stroke="var(--elf-primary)" stroke-width="2" />
      <circle r="4" fill="var(--elf-primary)" />
      <foreignObject :x="tag.left ? -326 : 26" :y="tag.below ? 26 : -96" width="300" height="70" style="overflow: visible">
        <div class="flex h-full" :class="[tag.below ? 'items-start' : 'items-end', tag.left ? 'justify-end' : '']">
          <div class="w-max max-w-[290px] border-2 border-primary bg-card px-2 py-1 text-xs leading-snug font-semibold text-foreground">{{ data.callout }}</div>
        </div>
      </foreignObject>
    </g>
  </g>
</template>
