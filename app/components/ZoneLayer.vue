<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { nodesInZone, notesInZone } from '../../shared/project'
import type { Zone } from '../../shared/project'
import { follow } from '../utils/pointerFollow'

/** While a zone is being moved: its id, the offset so far (cells) and the parts and notes that ride along. */
export interface ZoneDrag { id: string; dx: number; dy: number; nodes: Set<string>; notes: Set<string> }

const emit = defineEmits<{ drag: [ZoneDrag | null] }>()
const CELL = 16
const { project, selection, moveZone, resizeZone, renameZone, picked, pick, bright } = useProject()
const { editing } = useDraw()
const { screenToFlowCoordinate, viewport } = useVueFlow('sim')

// Titles, descriptions and handles keep a readable size on screen when the view is zoomed out (1 = no change).
const k = computed(() => Math.min(5, Math.max(1, 1 / viewport.value.zoom)))

const move = ref<ZoneDrag | null>(null)
const resize = ref<{ id: string; x: number; y: number; w: number; h: number } | null>(null)
const editor = ref<HTMLInputElement[]>([])
// The name field opens focused with its text selected, ready to type over.
watch(editing, e => e?.kind === 'zone' && nextTick(() => { editor.value[0]?.focus(); editor.value[0]?.select() }))
const nameOpen = (id: string) => editing.value?.kind === 'zone' && editing.value.id === id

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

/** Shift+press on the name: every part inside the zone joins the selection. */
function addParts(z: Zone) {
  pick([...picked().nodes, ...nodesInZone(project.value, z.id)], picked().notes)
}

function startMove(z: Zone, e: PointerEvent) {
  selection.value = { zoneId: z.id }
  move.value = { id: z.id, dx: 0, dy: 0, nodes: new Set(nodesInZone(project.value, z.id)), notes: new Set(notesInZone(project.value, z.id)) }
  follow(e, cellAt, (dx, dy) => {
    move.value = { ...move.value!, dx, dy }
    emit('drag', move.value)
  }, (moved) => {
    const m = move.value
    move.value = null
    emit('drag', null)
    if (moved && m) moveZone(m.id, m.dx, m.dy)
  })
}

// Four corners and four edges; sx / sy say which sides the handle drags (0 = that axis stays).
const HANDLES = [
  { k: 'nw', sx: -1, sy: -1, cursor: 'cursor-nwse-resize' },
  { k: 'n', sx: 0, sy: -1, cursor: 'cursor-ns-resize' },
  { k: 'ne', sx: 1, sy: -1, cursor: 'cursor-nesw-resize' },
  { k: 'e', sx: 1, sy: 0, cursor: 'cursor-ew-resize' },
  { k: 'se', sx: 1, sy: 1, cursor: 'cursor-nwse-resize' },
  { k: 's', sx: 0, sy: 1, cursor: 'cursor-ns-resize' },
  { k: 'sw', sx: -1, sy: 1, cursor: 'cursor-nesw-resize' },
  { k: 'w', sx: -1, sy: 0, cursor: 'cursor-ew-resize' },
] as const
const at = (s: number) => (s < 0 ? '0%' : s > 0 ? '100%' : '50%')

function startResize(z: Zone, c: (typeof HANDLES)[number], e: PointerEvent) {
  follow(e, cellAt, (dx, dy) => {
    // The opposite side stays; the zone never gets smaller than 2x2.
    const w = c.sx ? Math.max(2, z.w + c.sx * dx) : z.w, h = c.sy ? Math.max(2, z.h + c.sy * dy) : z.h
    resize.value = { id: z.id, x: c.sx < 0 ? z.x + z.w - w : z.x, y: c.sy < 0 ? z.y + z.h - h : z.y, w, h }
  }, (moved) => {
    const r = resize.value
    resize.value = null
    if (moved && r) resizeZone(r.id, r)
  })
}

function finishRename(z: Zone, e: Event, keep: boolean) {
  if (!nameOpen(z.id)) return
  editing.value = null
  if (keep) renameZone(z.id, (e.target as HTMLInputElement).value)
}
</script>

<template>
  <!-- Behind parts and wires: the fill and the border strips. Only the strips and the handles take the pointer. -->
  <div class="sim-k pointer-events-none absolute top-0 left-0" style="z-index: -1" :style="{ '--k': k }">
    <div
      v-for="z in shown"
      :key="z.id"
      class="sim-zone absolute border border-dashed"
      :class="bright && !bright.zones.has(z.id) && 'opacity-20'"
      :data-dim="bright && !bright.zones.has(z.id) ? true : undefined"
      :data-id="z.id"
      :style="{
        left: `${z.x * CELL}px`,
        top: `${z.y * CELL}px`,
        width: `${z.w * CELL}px`,
        height: `${z.h * CELL}px`,
        '--zone': `var(--color-zone-${z.color ?? 'slate'})`,
        borderColor: 'var(--zone)',
        background: 'color-mix(in srgb, var(--zone) 7%, transparent)',
      }"
    >
      <div
        v-if="selection.zoneId === z.id"
        data-export-skip
        class="pointer-events-none absolute -inset-[3px] border-2"
        style="border-color: var(--zone)"
      />
      <div
        v-for="side in ['top-0 left-0 w-full -translate-y-1/2', 'bottom-0 left-0 w-full translate-y-1/2', 'top-0 left-0 h-full -translate-x-1/2', 'top-0 right-0 h-full translate-x-1/2']"
        :key="side"
        class="nodrag nopan pointer-events-auto absolute cursor-move"
        :class="side"
        :style="side.includes('w-full') ? { height: 'calc(6px * var(--k))' } : { width: 'calc(6px * var(--k))' }"
        @pointerdown.stop="startMove(z, $event)"
      />
      <template v-if="selection.zoneId === z.id">
        <div
          v-for="c in HANDLES"
          :key="c.k"
          data-export-skip
          class="nodrag nopan pointer-events-auto absolute size-2.5 border-2 bg-background"
          :class="c.cursor"
          :style="{ borderColor: 'var(--zone)', left: at(c.sx), top: at(c.sy), transform: 'translate(-50%, -50%) scale(var(--k))' }"
          @pointerdown.stop="startResize(z, c, $event)"
        />
      </template>
    </div>
  </div>
  <!-- Name tab and description above wires and parts, so neither is covered; only the tab takes the pointer. -->
  <div class="sim-k pointer-events-none absolute top-0 left-0" style="z-index: 2500" :style="{ '--k': k }">
    <div
      v-for="z in shown"
      :key="z.id"
      class="sim-zone-head absolute"
      :class="bright && !bright.zones.has(z.id) && 'opacity-20'"
      :data-dim="bright && !bright.zones.has(z.id) ? true : undefined"
      :data-id="z.id"
      :style="{ left: `${z.x * CELL}px`, top: `${z.y * CELL}px`, '--zone': `var(--color-zone-${z.color ?? 'slate'})` }"
    >
      <!-- Tab and description share one row above the zone's top edge, as wide as the zone. -->
      <div
        class="absolute bottom-full left-0 flex h-5 items-stretch"
        :style="{ width: `calc(${z.w * CELL}px / var(--k))`, transformOrigin: 'left bottom', transform: 'scale(var(--k))' }"
      >
        <div
          class="nodrag nopan pointer-events-auto -ml-px flex max-w-[60%] shrink-0 cursor-move items-center px-1.5 text-xs leading-none font-semibold whitespace-nowrap text-[#050505]"
          style="background: var(--zone)"
          :title="`${z.name}${z.description ? ` — ${z.description}` : ''} · ${L('sürükle: taşı, çift tıkla: yeniden adlandır, Shift+tıkla: parçalarını seç', 'drag: move, double-click: rename, Shift+click: select its parts')}`"
          @pointerdown.stop="!nameOpen(z.id) && ($event.shiftKey ? addParts(z) : startMove(z, $event))"
          @dblclick.stop="editing = { kind: 'zone', id: z.id }"
        >
          <input
            v-if="nameOpen(z.id)"
            ref="editor"
            :value="z.name"
            maxlength="40"
            :aria-label="L('Alan adı', 'Zone name')"
            class="w-36 bg-background px-0.5 text-foreground outline-none"
            @keydown.enter="finishRename(z, $event, true)"
            @keydown.esc="finishRename(z, $event, false)"
            @blur="finishRename(z, $event, true)"
            @pointerdown.stop
            @keydown.stop
          >
          <span v-else class="truncate">{{ z.name }}</span>
        </div>
        <p
          v-if="z.description"
          class="pointer-events-none flex min-w-0 flex-1 items-center border border-l-0 px-1.5 text-[11px] leading-none text-foreground/90"
          style="border-color: var(--zone); background: color-mix(in srgb, var(--zone) 14%, var(--elf-card))"
        >
          <span class="truncate">{{ z.description }}</span>
        </p>
      </div>
    </div>
  </div>
</template>
