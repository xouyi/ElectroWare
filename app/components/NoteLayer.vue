<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { NOTE_MIN_H, NOTE_MIN_W } from '../../shared/project'
import type { Note } from '../../shared/project'
import { follow } from '../utils/pointerFollow'
import type { ZoneDrag } from './ZoneLayer.vue'

const props = defineProps<{ zoneDrag: ZoneDrag | null }>()
const CELL = 16
const { project, selection, moveNote, resizeNote, setNoteText, discardNote, toggle, bright } = useProject()
const { editing } = useDraw()
const { touch } = useDevice()
const { screenToFlowCoordinate, viewport } = useVueFlow('sim')

// Text keeps a readable size when the view is zoomed out (1 = no change): at least ~10px on screen, up to 4x.
const k = computed(() => Math.round(Math.min(4, Math.max(1, 0.85 / viewport.value.zoom)) * 20) / 20)

const move = ref<{ id: string; dx: number; dy: number } | null>(null)
const resize = ref<{ id: string; x: number; y: number; w: number; h: number } | null>(null)
const editor = ref<HTMLTextAreaElement[]>([])
// Caret at the end: typing must not wipe a note that already has text.
watch(editing, e => e?.kind === 'note' && nextTick(() => { const t = editor.value[0]; t?.focus(); t?.setSelectionRange(t.value.length, t.value.length) }))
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
  const text = (e.target as HTMLTextAreaElement).value
  if (!n.text && !text.trim()) discardNote(n.id)
  else if (keep) setNoteText(n.id, text)
}
</script>

<template>
  <!-- Box (fill and border) above zones, below parts and wires. -->
  <div class="sim-k pointer-events-none absolute top-0 left-0" style="z-index: -1" :style="{ '--k': k }">
    <div
      v-for="n in shown"
      :key="n.id"
      class="sim-note nodrag nopan pointer-events-auto absolute cursor-move overflow-hidden border"
      :class="bright && !bright.notes.has(n.id) && 'opacity-20'"
      :data-dim="bright && !bright.notes.has(n.id) ? true : undefined"
      :data-id="n.id"
      :style="{
        left: `${n.x * CELL}px`,
        top: `${n.y * CELL}px`,
        width: `${n.w * CELL}px`,
        height: `${n.h * CELL}px`,
        '--zone': `var(--color-zone-${n.color ?? 'amber'})`,
        borderColor: 'var(--zone)',
        background: 'color-mix(in srgb, var(--zone) 18%, var(--elf-card))',
        overflow: 'visible',
      }"
      :title="n.text || undefined"
      @pointerdown.stop="!open(n.id) && ($event.shiftKey || $event.ctrlKey || $event.metaKey ? toggle([], [n.id]) : startMove(n, $event))"
      @dblclick.stop="editing = { kind: 'note', id: n.id }"
    >
      <div v-if="selection.noteId === n.id || selection.noteIds?.includes(n.id)" data-export-skip class="pointer-events-none absolute -inset-[3px] border-2" style="border-color: var(--zone)" />
      <div
        v-if="selection.noteId === n.id && !open(n.id)"
        data-export-skip
        class="absolute right-0 bottom-0 cursor-nwse-resize border-2 bg-background"
        style="border-color: var(--zone); width: calc(0.75rem * var(--k)); height: calc(0.75rem * var(--k)); transform: translate(50%, 50%)"
        :title="L('Boyutlandır', 'Resize')"
        @pointerdown.stop="startResize(n, $event)"
      />
    </div>
  </div>
  <!-- Text above wires and zone name tabs: each line sits on an opaque token background, so a wire crossing a note never runs through letters. -->
  <div class="sim-k pointer-events-none absolute top-0 left-0" style="z-index: 2600" :style="{ '--k': k }">
    <div
      v-for="n in shown"
      :key="n.id"
      class="sim-note-head absolute"
      :class="bright && !bright.notes.has(n.id) && 'opacity-20'"
      :data-dim="bright && !bright.notes.has(n.id) ? true : undefined"
      :style="{ left: `${n.x * CELL}px`, top: `${n.y * CELL}px`, width: `${n.w * CELL}px`, height: `${n.h * CELL}px`, '--zone': `var(--color-zone-${n.color ?? 'amber'})` }"
    >
    <textarea
      v-if="open(n.id)"
      ref="editor"
      :value="n.text"
      maxlength="500"
      :aria-label="L('Not metni', 'Note text')"
      class="pointer-events-auto absolute top-0 left-0 resize-none cursor-text bg-background p-1.5 text-xs leading-snug text-foreground outline-none"
      :style="{ width: 'calc(100% / var(--k))', height: 'calc(100% / var(--k))', transformOrigin: 'left top', transform: 'scale(var(--k))' }"
      @keydown.esc="finish(n, $event, true)"
      @blur="finish(n, $event, true)"
      @pointerdown.stop
      @keydown.stop
    />
    <!-- Counter-scaled to a readable size; what does not fit is clipped with a fade (full text on hover and in the inspector). -->
    <div
      v-else
      class="sim-note-text absolute top-0 left-0 overflow-hidden px-1.5 pt-1.5 pb-2 text-xs leading-snug break-words whitespace-pre-wrap text-foreground"
      :style="{ width: 'calc(100% / var(--k))', height: 'calc(100% / var(--k))', transformOrigin: 'left top', transform: 'scale(var(--k))' }"
    >
      <span v-if="n.text" class="sim-note-line">{{ n.text }}</span>
      <span v-else data-export-skip class="sim-note-line text-muted-foreground">{{ touch ? L('Not yazmak için çift dokun', 'Double-tap to write a note') : L('Not yazmak için çift tıkla', 'Double-click to write a note') }}</span>
    </div>
    </div>
  </div>
</template>
