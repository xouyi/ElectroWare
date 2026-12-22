<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { nodesInZone } from '../../shared/project'
import type { Zone } from '../../shared/project'

/** While a zone is being moved: its id, the offset so far (cells) and the parts that ride along. */
export interface ZoneDrag { id: string; dx: number; dy: number; nodes: Set<string> }

const emit = defineEmits<{ drag: [ZoneDrag | null] }>()
const CELL = 16
const { project, selection, moveZone, resizeZone, renameZone } = useProject()
const { screenToFlowCoordinate } = useVueFlow('sim')

const move = ref<ZoneDrag | null>(null)
const resize = ref<{ id: string; x: number; y: number; w: number; h: number } | null>(null)
const editing = ref<string>()
const editor = ref<HTMLInputElement[]>([])
// The name field opens focused with its text selected, ready to type over.
watch(editing, id => id && nextTick(() => { editor.value[0]?.focus(); editor.value[0]?.select() }))

/** Zones as drawn: a zone being moved or resized shows its draft. */
const shown = computed(() => (project.value.zones ?? []).map((z) => {
  if (resize.value?.id === z.id) return { ...z, ...resize.value }
  if (move.value?.id === z.id) return { ...z, x: z.x + move.value.dx, y: z.y + move.value.dy }
  return z
}))

const cellAt = (e: PointerEvent) => {
  const p = screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
  return { x: p.x / CELL, y: p.y / CELL }
}

/** Follows the pointer from a press on `el` until release; `step` gets the offset in whole cells. */
function follow(e: PointerEvent, step: (dx: number, dy: number) => void, done: (moved: boolean) => void) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const start = cellAt(e)
  let moved = false
  const onMove = (ev: PointerEvent) => {
    const p = cellAt(ev)
    const dx = Math.round(p.x - start.x), dy = Math.round(p.y - start.y)
    moved ||= dx !== 0 || dy !== 0
    step(dx, dy)
  }
  const end = (commit: boolean) => {
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('lostpointercapture', cancel)
    done(commit && moved)
  }
  const up = () => end(true)
  const cancel = () => end(false)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', up)
  el.addEventListener('lostpointercapture', cancel)
}

function startMove(z: Zone, e: PointerEvent) {
  selection.value = { zoneId: z.id }
  move.value = { id: z.id, dx: 0, dy: 0, nodes: new Set(nodesInZone(project.value, z.id)) }
  follow(e, (dx, dy) => {
    move.value = { ...move.value!, dx, dy }
    emit('drag', move.value)
  }, (moved) => {
    const m = move.value
    move.value = null
    emit('drag', null)
    if (moved && m) moveZone(m.id, m.dx, m.dy)
  })
}

const CORNERS = [
  { k: 'nw', sx: -1, sy: -1, cursor: 'cursor-nwse-resize' },
  { k: 'ne', sx: 1, sy: -1, cursor: 'cursor-nesw-resize' },
  { k: 'sw', sx: -1, sy: 1, cursor: 'cursor-nesw-resize' },
  { k: 'se', sx: 1, sy: 1, cursor: 'cursor-nwse-resize' },
] as const

function startResize(z: Zone, c: (typeof CORNERS)[number], e: PointerEvent) {
  follow(e, (dx, dy) => {
    // The opposite corner stays; the zone never gets smaller than 2x2.
    const w = Math.max(2, z.w + c.sx * dx), h = Math.max(2, z.h + c.sy * dy)
    resize.value = { id: z.id, x: c.sx < 0 ? z.x + z.w - w : z.x, y: c.sy < 0 ? z.y + z.h - h : z.y, w, h }
  }, (moved) => {
    const r = resize.value
    resize.value = null
    if (moved && r) resizeZone(r.id, r)
  })
}

function finishRename(z: Zone, e: Event, keep: boolean) {
  if (editing.value !== z.id) return
  editing.value = undefined
  if (keep) renameZone(z.id, (e.target as HTMLInputElement).value)
}
</script>

<template>
  <!-- Behind parts and wires; only the border strips, the name tab and the handles take the pointer. -->
  <div class="pointer-events-none absolute top-0 left-0" style="z-index: -1">
    <div
      v-for="z in shown"
      :key="z.id"
      class="sim-zone absolute border border-dashed"
      :style="{
        left: `${z.x * CELL}px`,
        top: `${z.y * CELL}px`,
        width: `${z.w * CELL}px`,
        height: `${z.h * CELL}px`,
        '--zone': `var(--color-zone-${z.color ?? 'slate'})`,
        borderColor: 'var(--zone)',
        background: 'color-mix(in srgb, var(--zone) 7%, transparent)',
        outline: selection.zoneId === z.id ? '1px solid var(--zone)' : undefined,
      }"
    >
      <div
        v-for="side in ['top-0 left-0 h-1.5 w-full -translate-y-1/2', 'bottom-0 left-0 h-1.5 w-full translate-y-1/2', 'top-0 left-0 h-full w-1.5 -translate-x-1/2', 'top-0 right-0 h-full w-1.5 translate-x-1/2']"
        :key="side"
        class="nodrag nopan pointer-events-auto absolute cursor-move"
        :class="side"
        @pointerdown.stop="startMove(z, $event)"
      />
      <div
        class="nodrag nopan pointer-events-auto absolute bottom-full -left-px flex h-4 cursor-move items-center px-1 font-mono text-[10px] leading-none font-semibold whitespace-nowrap text-background"
        style="background: var(--zone)"
        :title="`${z.name} — sürükle: taşı, çift tıkla: yeniden adlandır`"
        @pointerdown.stop="editing !== z.id && startMove(z, $event)"
        @dblclick.stop="editing = z.id"
      >
        <input
          v-if="editing === z.id"
          ref="editor"
          :value="z.name"
          maxlength="40"
          aria-label="Alan adı"
          class="w-32 bg-background px-0.5 text-foreground outline-none"
          @keydown.enter="finishRename(z, $event, true)"
          @keydown.esc="finishRename(z, $event, false)"
          @blur="finishRename(z, $event, true)"
          @pointerdown.stop
          @keydown.stop
        >
        <template v-else>{{ z.name }}</template>
      </div>
      <template v-if="selection.zoneId === z.id">
        <div
          v-for="c in CORNERS"
          :key="c.k"
          class="nodrag nopan pointer-events-auto absolute size-2 border bg-background"
          :class="c.cursor"
          :style="{ borderColor: 'var(--zone)', [c.sx < 0 ? 'left' : 'right']: '-4px', [c.sy < 0 ? 'top' : 'bottom']: '-4px' }"
          @pointerdown.stop="startResize(z, c, $event)"
        />
      </template>
    </div>
  </div>
</template>
