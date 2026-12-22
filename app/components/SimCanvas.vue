<script setup lang="ts">
import { ConnectionMode, VueFlow, useVueFlow } from '@vue-flow/core'
import type { Connection, Edge, Node, NodeDragEvent } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { MiniMap } from '@vue-flow/minimap'
import { catalog } from '../../shared/catalog'
import { canConnect, portFull, portPosition } from '../../shared/project'
import { pinSizes } from '../utils/pins'
import DeviceNode from './DeviceNode.vue'
import type { DeviceData } from './DeviceNode.vue'
import WireEdge from './WireEdge.vue'
import type { WireData } from './WireEdge.vue'

const CELL = 16
const { project, selection, findings, addNode, moveNode, rotateNode, deleteSelection, connect, undo, redo } = useProject()
const { screenToFlowCoordinate, setCenter, findNode, fitView } = useVueFlow('sim')

const root = ref<HTMLElement>()
const focused = ref<string>()
const flagged = computed(() => ({
  nodes: new Set(findings.value?.flatMap(f => f.nodeIds)),
  wires: new Set(findings.value?.flatMap(f => f.wireIds)),
}))

const nodes = computed<Node<DeviceData>[]>(() => project.value.nodes.map(n => ({
  id: n.id,
  type: 'device',
  position: { x: n.x * CELL, y: n.y * CELL },
  selected: selection.value.nodeId === n.id,
  data: { node: n, def: catalog[n.device]!, focused: focused.value === n.id, flagged: flagged.value.nodes.has(n.id) },
})))

// Part bodies for wire routing, kept as the same array until a part moves, turns, appears or goes.
const boxes = computed((old?: WireData['boxes']) => {
  const v = project.value.nodes.flatMap((n) => {
    const def = catalog[n.device]
    if (!def) return []
    const turned = n.rotation === 90 || n.rotation === 270
    return [{ id: n.id, x: n.x * CELL, y: n.y * CELL, w: (turned ? def.height : def.width) * CELL, h: (turned ? def.width : def.height) * CELL }]
  })
  return old && JSON.stringify(old) === JSON.stringify(v) ? old : v
})

const edges = computed<Edge<WireData>[]>(() => {
  const pairCount = new Map<string, number>()
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
  for (const w of project.value.wires) pairCount.set(key(w.from[0], w.to[0]), (pairCount.get(key(w.from[0], w.to[0])) ?? 0) + 1)
  const seen = new Map<string, number>()
  return project.value.wires.map((w) => {
    const k = key(w.from[0], w.to[0])
    const i = seen.get(k) ?? 0
    seen.set(k, i + 1)
    return {
      id: w.id,
      type: 'wire',
      source: w.from[0],
      sourceHandle: w.from[1],
      target: w.to[0],
      targetHandle: w.to[1],
      selected: selection.value.wireId === w.id,
      // Above every node (a selected node sits at 1000) so the last pixels of a wire inside a device body stay visible.
      zIndex: 2000,
      data: { wire: w, lane: i - (pairCount.get(k)! - 1) / 2, selected: selection.value.wireId === w.id, flagged: flagged.value.wires.has(w.id), boxes: boxes.value },
    }
  })
})

// Clip for every wire's hit path: the plane minus a disc at each pin (see WireEdge).
const pinHoles = computed(() => ['M-1e6,-1e6 H1e6 V1e6 H-1e6 Z', ...project.value.nodes.flatMap((n) => {
  const def = catalog[n.device]
  if (!def) return []
  const sizes = pinSizes(def, CELL)
  return def.ports.map((port) => {
    const q = portPosition(n, def, port.id)
    const r = sizes.get(port.id)! / 2 + 1
    return `M${q.x * CELL - r},${q.y * CELL} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0`
  })
})].join(' '))

const portOf = (nodeId: string, portId?: string | null) => {
  const n = project.value.nodes.find(x => x.id === nodeId)
  return n && portId ? catalog[n.device]?.ports.find(p => p.id === portId) : undefined
}

// Vue Flow also runs this on every edge it is given: an existing wire is valid even though it fills its terminals.
function isValidConnection(c: Connection | Edge) {
  if ('id' in c && project.value.wires.some(w => w.id === c.id)) return true
  const a = portOf(c.source, c.sourceHandle), b = portOf(c.target, c.targetHandle)
  return !!a && !!b && !(c.source === c.target && a.id === b.id) && canConnect(a, b)
    && !portFull(project.value, [c.source, a.id]) && !portFull(project.value, [c.target, b.id])
}

function onConnect(c: Connection) {
  if (isValidConnection(c)) connect([c.source, c.sourceHandle!], [c.target, c.targetHandle!])
}

// Selected on drop, not on drag start: that would rebuild `nodes` mid-drag. With node-drag-threshold 0 the grab
// point is the pointerdown position, so the node follows from the first pixel (default 1 grabs at the first move).
function onDragStop({ node, nodes: dragged }: NodeDragEvent) {
  select({ nodeId: node.id })
  for (const d of dragged) {
    const x = Math.round(d.position.x / CELL), y = Math.round(d.position.y / CELL)
    const n = project.value.nodes.find(p => p.id === d.id)
    if (n && (n.x !== x || n.y !== y)) moveNode(d.id, x, y)
  }
}

function select(next: { nodeId?: string; wireId?: string }) {
  selection.value = next
  if (next.nodeId !== focused.value) focused.value = undefined
}

function onDrop(e: DragEvent) {
  const device = e.dataTransfer?.getData('application/x-sim-device')
  const def = device ? catalog[device] : undefined
  if (!def) return
  const p = screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
  addNode(def.id, Math.round(p.x / CELL - def.width / 2), Math.round(p.y / CELL - def.height / 2))
}

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  if (t?.closest('input, textarea, select, [contenteditable="true"]')) return
  const mod = e.ctrlKey || e.metaKey
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
  }
  else if (!mod && (e.key === 'r' || e.key === 'R') && selection.value.nodeId) rotateNode(selection.value.nodeId)
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    // Only when the canvas (or nothing) has focus: a focused button or switch must not delete the part.
    const a = document.activeElement
    if (a && a !== document.body && !root.value?.contains(a)) return
    if (selection.value.nodeId || selection.value.wireId) { e.preventDefault(); deleteSelection() }
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function focusNode(id: string) {
  const n = findNode(id)
  if (!n) return
  select({ nodeId: id })
  focused.value = id
  setCenter(n.position.x + n.dimensions.width / 2, n.position.y + n.dimensions.height / 2, { zoom: 1, duration: 300 })
}

defineExpose({ focusNode, fitView: () => fitView({ padding: 0.05, duration: 300 }) })
</script>

<template>
  <div ref="root" class="size-full" @dragover.prevent @drop.prevent="onDrop">
    <svg class="absolute size-0" aria-hidden="true">
      <clipPath id="sim-pin-holes" clipPathUnits="userSpaceOnUse"><path :d="pinHoles" clip-rule="evenodd" /></clipPath>
    </svg>
    <VueFlow
      id="sim"
      :nodes="nodes"
      :edges="edges"
      :node-types="{ device: markRaw(DeviceNode) }"
      :edge-types="{ wire: markRaw(WireEdge) }"
      :connection-mode="ConnectionMode.Loose"
      :is-valid-connection="isValidConnection"
      :connection-radius="12"
      snap-to-grid
      :node-drag-threshold="0"
      :snap-grid="[CELL, CELL]"
      :delete-key-code="null"
      :selection-key-code="null"
      :multi-selection-key-code="null"
      :zoom-on-double-click="false"
      :min-zoom="0.2"
      :max-zoom="4"
      :default-viewport="{ x: 40, y: 40, zoom: 1 }"
      fit-view-on-init
      class="bg-card"
      @connect="onConnect"
      @node-drag-stop="onDragStop"
      @node-click="({ node }) => select({ nodeId: node.id })"
      @edge-click="({ edge }) => select({ wireId: edge.id })"
      @pane-click="select({})"
    >
      <!-- offset = dot radius puts both layers' dot centres on grid points, so every 5th dot lines up with the minor grid. -->
      <Background variant="dots" :gap="CELL" :size="1.5" :offset="0.75" color="var(--color-grid-dot)" />
      <Background id="major" variant="dots" :gap="CELL * 5" :size="2.5" :offset="1.25" color="var(--color-grid-dot-major)" />
      <MiniMap
        pannable
        zoomable
        node-color="var(--elf-input)"
        node-stroke-color="var(--elf-border)"
        mask-color="color-mix(in srgb, var(--elf-background) 60%, transparent)"
        :width="160"
        :height="110"
        :node-border-radius="0"
      />
    </VueFlow>
  </div>
</template>
