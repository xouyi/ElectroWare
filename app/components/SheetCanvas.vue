<script setup lang="ts">
// One subsystem sheet on a canvas of its own, offscreen: the app's parts and wires drawn from a page project, so the
// user's canvas, selection and history are not involved. Emits the light-theme picture once everything is measured.
import { VueFlow, useVueFlow } from '@vue-flow/core'
import type { Edge, Node } from '@vue-flow/core'
import { catalog, shortOf } from '../../shared/catalog'
import { nodeBox } from '../../shared/project'
import { endOf, routeAll } from '../../shared/routeAll'
import type { Sheet } from '../../shared/sheets'
import { layoutTags, tagLength } from '../../shared/virtual'
import { WIRE_STROKE } from '../../shared/wire'
import { toPath } from '../../shared/route'
import { diagramImage } from '../utils/exportDiagram'
import DeviceNode from './DeviceNode.vue'
import type { DeviceData } from './DeviceNode.vue'
import WireEdge from './WireEdge.vue'
import type { WireData } from './WireBody.vue'

const props = defineProps<{ sheet: Sheet }>()
const emit = defineEmits<{ done: [image: string]; fail: [error: unknown] }>()
const CELL = 16
// Read once: the parent gives every sheet its own instance.
const page = props.sheet.project!

provide('sim-routes', shallowRef(routeAll(page)))
provide('sim-tags', computed(() => new Map()))
provide('sim-end-drag', () => {})

const nodes: Node<DeviceData>[] = page.nodes.map(n => ({
  id: n.id,
  type: 'device',
  position: { x: n.x * CELL, y: n.y * CELL },
  data: { node: n, def: catalog[n.device]!, focused: false, flagged: false, highlighted: false, current: false, shine: false, ends: [] },
}))
const edges: Edge<WireData>[] = page.wires.filter(w => !w.virtual).map(w => ({
  id: w.id,
  type: 'wire',
  source: w.from[0],
  sourceHandle: w.from[1],
  target: w.to[0],
  targetHandle: w.to[1],
  zIndex: 2000,
  data: { wire: w, lane: 0, selected: false, flagged: false, highlighted: false, current: false, done: false },
}))

// Wires leaving the page: the same stub and tag as a virtual wire, at the end that is here.
const stubs = (() => {
  const ends = props.sheet.stubs!.flatMap((s) => {
    const e = endOf(page, s.at)
    return e ? [{ key: s.wire.id, node: s.at[0], pin: e.p, dir: e.dir, box: e.box, length: tagLength(s.text) }] : []
  })
  const laid = layoutTags(ends)
  return props.sheet.stubs!.flatMap((s) => {
    const t = laid.get(s.wire.id)
    return t ? [{ ...t, text: s.text, color: `var(--color-wire-${s.wire.color}, var(--color-wire-white))`, width: WIRE_STROKE[s.wire.awg as keyof typeof WIRE_STROKE] ?? 3 }] : []
  })
})()
// Part names are hover chrome on the canvas; on paper the builder needs them under every part.
const captions = page.nodes.map((n) => {
  const b = nodeBox(n)
  return { id: n.id, text: [n.label, shortOf(catalog[n.device])].filter((t, i, a) => t && (i === 0 || t.toLowerCase() !== a[0]?.toLowerCase())).join(' · '), x: (b.x + b.w / 2) * CELL, y: (b.y + b.h) * CELL + 2 }
})

const root = ref<HTMLElement>()
const { findNode } = useVueFlow('sim-sheet')
/** A frame, or 100 ms where frames do not come (a tab in the background). */
const frame = () => new Promise<void>((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100) })
onMounted(async () => {
  try {
    for (let i = 0; ; i++) {
      await frame()
      if (page.nodes.every(n => findNode(n.id)?.dimensions.width) && root.value!.querySelectorAll('.vue-flow__edge').length === edges.length) break
      if (i > 200) throw new Error(L('Sayfa çizilemedi.', 'A sheet could not be drawn.'))
    }
    await frame()
    await frame()
    emit('done', await diagramImage('png', true, root.value))
  }
  catch (e) { emit('fail', e) }
})
</script>

<template>
  <div ref="root" inert aria-hidden="true" class="pointer-events-none fixed top-0 print:hidden [&_.part-caption]:hidden" style="left: -200vw; width: 1600px; height: 1000px">
    <VueFlow
      id="sim-sheet"
      :nodes="nodes"
      :edges="edges"
      :node-types="{ device: markRaw(DeviceNode) }"
      :edge-types="{ wire: markRaw(WireEdge) }"
      :default-viewport="{ x: 0, y: 0, zoom: 1 }"
      :min-zoom="0.2"
      class="bg-card"
    >
      <template #zoom-pane>
        <div
          v-for="z in page.zones"
          :key="z.id"
          class="sim-zone absolute border border-dashed"
          :style="{ left: `${z.x * CELL}px`, top: `${z.y * CELL}px`, width: `${z.w * CELL}px`, height: `${z.h * CELL}px`, borderColor: `var(--color-zone-${z.color ?? 'slate'})`, zIndex: -1 }"
        />
        <div
          v-for="n in page.notes"
          :key="n.id"
          class="sim-note absolute overflow-hidden border p-1.5 text-xs leading-snug break-words whitespace-pre-wrap text-foreground"
          :style="{ left: `${n.x * CELL}px`, top: `${n.y * CELL}px`, width: `${n.w * CELL}px`, height: `${n.h * CELL}px`, borderColor: `var(--color-zone-${n.color ?? 'amber'})` }"
        >{{ n.text }}</div>
        <svg class="pointer-events-none absolute top-0 left-0 size-px overflow-visible" style="z-index: 2100">
          <g v-for="(s, i) in stubs" :key="i" class="sim-stub">
            <path :d="toPath(s.points.slice(1))" fill="none" stroke="var(--color-wire-casing)" :stroke-width="s.width + 2" />
            <path :d="toPath(s.points.slice(1))" fill="none" :stroke="s.color" :stroke-width="s.width" />
            <path :d="toPath(s.points.slice(0, 2))" fill="none" :stroke="s.color" stroke-width="1.5" />
            <rect :x="s.rect.x" :y="s.rect.y" :width="s.rect.w" :height="s.rect.h" fill="var(--elf-card)" :stroke="s.color" stroke-width="1.5" />
            <text class="font-mono" :transform="`translate(${s.rect.x + s.rect.w / 2} ${s.rect.y + s.rect.h / 2})${s.vertical ? ' rotate(-90)' : ''}`" font-size="9" text-anchor="middle" dominant-baseline="central" fill="var(--elf-foreground)">{{ s.text }}</text>
          </g>
        </svg>
        <span
          v-for="c in captions"
          :key="c.id"
          class="absolute -translate-x-1/2 bg-card px-0.5 text-[11px] leading-tight font-semibold whitespace-nowrap text-foreground"
          :style="{ left: `${c.x}px`, top: `${c.y}px`, zIndex: 2200 }"
        >{{ c.text }}</span>
      </template>
    </VueFlow>
  </div>
</template>
