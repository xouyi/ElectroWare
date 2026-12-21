<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { EdgeProps, GraphNode } from '@vue-flow/core'
import { portPosition } from '../../shared/project'
import type { Wire } from '../../shared/project'
import { portDir, route, toPath } from '../../shared/route'
import type { Pt } from '../../shared/route'
import type { DeviceData } from './DeviceNode.vue'

export interface WireData { wire: Wire; lane: number; selected: boolean; flagged: boolean }

const props = defineProps<EdgeProps<WireData>>()
const { screenToFlowCoordinate } = useVueFlow()
const { patchWire } = useProject()

const CELL = 16
const AWG_WIDTH: Record<number, number> = { 6: 6, 12: 4, 14: 3.5, 18: 3, 22: 2 }
const width = computed(() => AWG_WIDTH[props.data.wire.awg] ?? Math.min(6, Math.max(2, 7 - props.data.wire.awg / 4)))
const color = computed(() => `var(--color-wire-${props.data.wire.color}, var(--color-wire-white))`)

/** Live port centre and outward direction: follows the node while Vue Flow drags it, before the store hears about the move. */
function end(n: GraphNode, portId: string) {
  const { node, def } = n.data as DeviceData
  const turned = node.rotation === 90 || node.rotation === 270
  const rel = portPosition({ ...node, x: 0, y: 0 }, def, portId)
  const dir = portDir(rel, turned ? def.height : def.width, turned ? def.width : def.height)
  return { p: { x: n.computedPosition.x + rel.x * CELL, y: n.computedPosition.y + rel.y * CELL }, dir }
}

const draft = ref<[number, number][] | null>(null)
const waypoints = computed(() => draft.value ?? props.data.wire.waypoints)
const ends = computed(() => [end(props.sourceNode, props.data.wire.from[1]), end(props.targetNode, props.data.wire.to[1])] as const)
const ctrl = computed<Pt[]>(() => [
  ends.value[0].p,
  ...waypoints.value.map(([x, y]) => ({ x: x * CELL, y: y * CELL })),
  ends.value[1].p,
])
const path = computed(() => {
  const [s, t] = ends.value
  return toPath(route(s.p, s.dir, t.p, t.dir, ctrl.value.slice(1, -1), props.data.lane))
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
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    const moved = draft.value!.some(([x, y], j) => x !== props.data.wire.waypoints[j]![0] || y !== props.data.wire.waypoints[j]![1])
    if (moved) patchWire(props.id, { waypoints: draft.value! })
    draft.value = null
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
}
</script>

<template>
  <g>
    <path v-if="data.selected" :d="path" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 5" stroke-opacity="0.45" stroke-linejoin="round" />
    <path v-if="data.flagged" :d="path" fill="none" stroke="var(--elf-destructive)" :stroke-width="width + 6" stroke-dasharray="5 4" stroke-linejoin="round" />
    <!-- Casing keeps a black wire visible on the dark canvas. -->
    <path :d="path" fill="none" stroke="var(--elf-input)" :stroke-width="width + 1.5" stroke-linejoin="round" stroke-linecap="round" />
    <path :d="path" fill="none" :stroke="color" :stroke-width="width" stroke-linejoin="round" stroke-linecap="round" />
    <path
      :d="path"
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
