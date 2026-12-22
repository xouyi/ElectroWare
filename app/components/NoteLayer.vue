<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { NOTE_MIN_H, NOTE_MIN_W } from '../../shared/project'
import type { Note } from '../../shared/project'
import { follow } from '../utils/pointerFollow'
import type { ZoneDrag } from './ZoneLayer.vue'

const props = defineProps<{ zoneDrag: ZoneDrag | null }>()
const CELL = 16
const { project, selection, moveNote, resizeNote, setNoteText } = useProject()
const { editing } = useDraw()
const { screenToFlowCoordinate } = useVueFlow('sim')

const move = ref<{ id: string; dx: number; dy: number } | null>(null)
const resize = ref<{ id: string; x: number; y: number; w: number; h: number } | null>(null)
const editor = ref<HTMLTextAreaElement[]>([])
watch(editing, e => e?.kind === 'note' && nextTick(() => { editor.value[0]?.focus(); editor.value[0]?.select() }))
const open = (id: string) => editing.value?.kind === 'note' && editing.value.id === id

/** Notes as drawn: moving, resizing or riding along with a zone shows the draft. */
const shown = computed(() => (project.value.notes ?? []).map((n) => {
  if (resize.value?.id === n.id) return { ...n, ...resize.value }
  if (move.value?.id === n.id) return { ...n, x: n.x + move.value.dx, y: n.y + move.value.dy }
  if (props.zoneDrag?.notes.has(n.id)) return { ...n, x: n.x + props.zoneDrag.dx, y: n.y + props.zoneDrag.dy }
  return n
}))

const cellAt = (e: PointerEvent) => {
  const p = screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
  return { x: p.x / CELL, y: p.y / CELL }
}

function startMove(n: Note, e: PointerEvent) {
  selection.value = { noteId: n.id }
  follow(e, cellAt, (dx, dy) => { move.value = { id: n.id, dx, dy } }, (moved) => {
    const m = move.value
    move.value = null
    if (moved && m) moveNote(n.id, n.x + m.dx, n.y + m.dy)
  })
}

function startResize(n: Note, e: PointerEvent) {
  follow(e, cellAt, (dx, dy) => { resize.value = { id: n.id, x: n.x, y: n.y, w: Math.max(NOTE_MIN_W, n.w + dx), h: Math.max(NOTE_MIN_H, n.h + dy) } }, (moved) => {
    const r = resize.value
    resize.value = null
    if (moved && r) resizeNote(n.id, r)
  })
}

function finish(n: Note, e: Event, keep: boolean) {
  if (!open(n.id)) return
  editing.value = null
  if (keep) setNoteText(n.id, (e.target as HTMLTextAreaElement).value)
}
</script>

<template>
  <!-- Above zones, below parts and wires. -->
  <div class="pointer-events-none absolute top-0 left-0" style="z-index: -1">
    <div
      v-for="n in shown"
      :key="n.id"
      class="sim-note nodrag nopan pointer-events-auto absolute cursor-move overflow-hidden border"
      :style="{
        left: `${n.x * CELL}px`,
        top: `${n.y * CELL}px`,
        width: `${n.w * CELL}px`,
        height: `${n.h * CELL}px`,
        '--zone': `var(--color-zone-${n.color ?? 'amber'})`,
        borderColor: 'var(--zone)',
        background: 'color-mix(in srgb, var(--zone) 18%, var(--elf-card))',
        outline: selection.noteId === n.id ? '2px solid var(--zone)' : undefined,
        outlineOffset: '1px',
        overflow: 'visible',
      }"
      @pointerdown.stop="!open(n.id) && startMove(n, $event)"
      @dblclick.stop="editing = { kind: 'note', id: n.id }"
    >
      <textarea
        v-if="open(n.id)"
        ref="editor"
        :value="n.text"
        maxlength="500"
        aria-label="Not metni"
        class="absolute inset-0 size-full resize-none cursor-text bg-background p-1.5 text-xs leading-snug text-foreground outline-none"
        @keydown.esc="finish(n, $event, true)"
        @blur="finish(n, $event, true)"
        @pointerdown.stop
        @keydown.stop
      />
      <div v-else class="size-full overflow-hidden p-1.5 text-xs leading-snug break-words whitespace-pre-wrap text-foreground">
        <span v-if="n.text">{{ n.text }}</span>
        <span v-else class="text-muted-foreground">Not yazmak için çift tıkla</span>
      </div>
      <div
        v-if="selection.noteId === n.id && !open(n.id)"
        class="absolute right-0 bottom-0 size-3 cursor-nwse-resize border-2 bg-background"
        style="border-color: var(--zone); transform: translate(50%, 50%)"
        title="Boyutlandır"
        @pointerdown.stop="startResize(n, $event)"
      />
    </div>
  </div>
</template>
