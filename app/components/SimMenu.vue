<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { ShallowRef } from 'vue'
import { zoneAround } from '../../shared/group'
import type { Align } from '../../shared/group'
import { NOTE_MIN_H, NOTE_MIN_W, ZONE_COLORS, defaultNoteSize, nodesInZone, notesInZone, wireAwgOptions } from '../../shared/project'
import type { Pt } from '../../shared/route'
import { outgoingWires } from '../../shared/virtual'
import { pairOf, spliceDevice, spliceName, spliceRefusal } from '../../shared/splice'
import { wireColorChoices } from '../../shared/canBus'
import { chain, nearestRun, pointOnRun, withCorner } from '../../shared/wireEdit'
import { wireInfo } from '../../shared/wireInfo'
import type { MenuTarget } from '../utils/menuTarget'

const props = defineProps<{ target: MenuTarget | null }>()
const emit = defineEmits<{ branch: [nodeId: string, free: string, style: { awg: number; color: string }, at: Pt]; fit: [] }>()
const CELL = 16
const { project, selection, picked, pick, deleteSelection, copySelection, duplicate, rotateNode, patchWire, recolorZone, recolorNote, addZone, addNote, align, distribute, paste, canPaste, splice, setVirtual, setOutgoingVirtual, isolateSelection } = useProject()
const { open: guideOpen } = useGuide()
const { editing } = useDraw()
const { viewport } = useVueFlow('sim')
// Routes of every wire as drawn (set by SimCanvas).
const routes = inject<ShallowRef<Map<string, Pt[]>>>('sim-routes')!
const routeOf = inject<(id: string) => Pt[] | undefined>('sim-route-of')!
// The zone's parts, or the multiple selection: what "outgoing wires" is measured from.
const group = computed(() => (zone.value ? nodesInZone(project.value, zone.value.id) : t.value?.kind === 'node' && count.value > 1 ? picked().nodes : []))
const outgoing = computed(() => outgoingWires(project.value, group.value))

const ALIGN = computed<[Align, string][]>(() => [['left', L('Sola', 'Left')], ['hcenter', L('Yatay ortala', 'Centre horizontally')], ['right', L('Sağa', 'Right')],
  ['top', L('Üste', 'Top')], ['vcenter', L('Dikey ortala', 'Centre vertically')], ['bottom', L('Alta', 'Bottom')]])
const t = computed(() => props.target)
const at = computed(() => t.value?.at ?? { x: 0, y: 0 })
const count = computed(() => picked().nodes.length + picked().notes.length)
const tid = computed(() => (t.value && 'id' in t.value ? t.value.id : undefined))
const wire = computed(() => (t.value?.kind === 'wire' ? project.value.wires.find(w => w.id === tid.value) : undefined))
const zone = computed(() => (t.value?.kind === 'zone' ? project.value.zones?.find(z => z.id === tid.value) : undefined))
const note = computed(() => (t.value?.kind === 'note' ? project.value.notes?.find(n => n.id === tid.value) : undefined))
const fixedColor = computed(() => !!(wire.value && wireInfo(project.value, wire.value.id, false)?.fixedColor))
// What a splice would use, and why not when it cannot be done.
const splicing = computed(() => {
  const w = wire.value
  if (!w) return undefined
  const why = spliceRefusal(project.value, w.id, uiLang.value)
  const dev = spliceDevice(project.value, w)
  const mate = pairOf(project.value, w)
  return { why, name: dev ? spliceName(dev) : '', pair: !!mate && !spliceRefusal(project.value, mate.id) }
})

const cellOf = (p: Pt) => ({ x: p.x / CELL, y: p.y / CELL })
// A name or text field opens only once the menu has let go of the focus (it traps focus until it is gone, and would steal it back).
let after: (() => void) | undefined
const edit = (kind: 'zone' | 'note', id: string | undefined) => { if (id) after = () => { editing.value = { kind, id } } }
function released(e: Event) {
  e.preventDefault()
  after?.()
  after = undefined
}

function addCorner() {
  const w = wire.value, line = w && routeOf(w.id)
  if (!w || !line) return
  const kept = w.waypoints.map(([x, y]) => ({ x: x * CELL, y: y * CELL }))
  const f = chain(line, kept)
  const k = nearestRun(f, at.value)
  const snap = (v: number) => Math.round(v / (CELL / 2)) * (CELL / 2)
  patchWire(w.id, { waypoints: withCorner(f, k, pointOnRun(f, k, at.value, snap)).map(p => [p.x / CELL, p.y / CELL]) })
}
function branch() {
  const w = wire.value
  const made = w && splice(w.id, routeOf, at.value)
  if (made) emit('branch', made.nodeId, made.free, made.style, at.value)
}
function enclose() {
  const { nodes, notes } = picked()
  const r = zoneAround(project.value, nodes, notes)
  if (!r) return
  addZone({ name: '', ...r, color: 'slate' })
  edit('zone', selection.value.zoneId)
}
function newZone(z: (typeof ZONE_PRESETS)[number]) {
  const c = cellOf(at.value)
  addZone({ name: presetZoneName(z), x: Math.round(c.x - 8), y: Math.round(c.y - 5), w: 16, h: 10, color: z.color })
  edit('zone', selection.value.zoneId)
}
function newNote() {
  const c = cellOf(at.value), s = defaultNoteSize(viewport.value.zoom)
  addNote({ text: '', x: Math.round(c.x - s.w / 2), y: Math.round(c.y - s.h / 2), w: Math.max(NOTE_MIN_W, s.w), h: Math.max(NOTE_MIN_H, s.h) })
  edit('note', selection.value.noteId)
}
const selectAll = () => pick(project.value.nodes.map(n => n.id), (project.value.notes ?? []).map(n => n.id))
const cut = () => { if (copySelection()) deleteSelection() }
</script>

<template>
  <!-- Focus stays where the action leaves it: no return to the canvas, the field an action opens takes it. -->
  <ElfContextMenuContent v-if="t" class="w-56" @close-auto-focus="released">
    <template v-if="t.kind === 'node'">
      <ElfContextMenuItem @select="copySelection()">{{ L('Kopyala', 'Copy') }}<ElfContextMenuShortcut class="sim-key">Ctrl+C</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuItem @select="cut">{{ L('Kes', 'Cut') }}<ElfContextMenuShortcut class="sim-key">Ctrl+X</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuItem @select="duplicate()">{{ L('Çoğalt', 'Duplicate') }}<ElfContextMenuShortcut class="sim-key">Ctrl+D</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuItem v-if="count === 1" @select="rotateNode(t.id)">{{ L('Döndür', 'Rotate') }}<ElfContextMenuShortcut class="sim-key">R</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuSub v-if="count > 1">
        <ElfContextMenuSubTrigger>{{ L('Hizala', 'Align') }}</ElfContextMenuSubTrigger>
        <ElfContextMenuSubContent>
          <ElfContextMenuItem v-for="[mode, label] in ALIGN" :key="mode" @select="align(mode)">{{ label }}</ElfContextMenuItem>
          <ElfContextMenuSeparator v-if="count > 2" />
          <ElfContextMenuItem v-if="count > 2" @select="distribute('x')">{{ L('Yatay eşit aralık', 'Space evenly, horizontal') }}</ElfContextMenuItem>
          <ElfContextMenuItem v-if="count > 2" @select="distribute('y')">{{ L('Dikey eşit aralık', 'Space evenly, vertical') }}</ElfContextMenuItem>
        </ElfContextMenuSubContent>
      </ElfContextMenuSub>
      <ElfContextMenuItem v-if="!guideOpen" @select="isolateSelection()">{{ L('İzole et', 'Isolate') }}<ElfContextMenuShortcut class="sim-key">I</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuItem @select="enclose">{{ L('Alan içine al', 'Put in a zone') }}</ElfContextMenuItem>
      <ElfContextMenuItem v-if="outgoing.some(w => !w.virtual)" @select="setOutgoingVirtual(group, true)">{{ L('Dışarı çıkan kabloları sanal yap', 'Make outgoing wires virtual') }}</ElfContextMenuItem>
      <ElfContextMenuItem v-if="outgoing.some(w => w.virtual)" @select="setOutgoingVirtual(group, false)">{{ L('Dışarı çıkan kabloları normal yap', 'Make outgoing wires normal') }}</ElfContextMenuItem>
      <ElfContextMenuSeparator />
      <ElfContextMenuItem variant="destructive" @select="deleteSelection()">{{ L('Sil', 'Delete') }}<ElfContextMenuShortcut class="sim-key">Delete</ElfContextMenuShortcut></ElfContextMenuItem>
    </template>

    <template v-else-if="t.kind === 'wire' && wire">
      <ElfContextMenuItem v-if="!wire.virtual" @select="addCorner">{{ L('Köşe ekle', 'Add corner') }}</ElfContextMenuItem>
      <ElfContextMenuItem @select="setVirtual([wire.id], !wire.virtual)">{{ wire.virtual ? L('Normal kabloya çevir', 'Turn into a normal wire') : L('Sanal yap', 'Make virtual') }}</ElfContextMenuItem>
      <ElfContextMenuItem v-if="!wire.virtual && wire.waypoints.length" @select="patchWire(wire.id, { waypoints: [] })">{{ L('Rotayı sıfırla', 'Reset route') }}</ElfContextMenuItem>
      <ElfContextMenuSub v-if="!fixedColor">
        <ElfContextMenuSubTrigger>{{ L('Renk', 'Colour') }}</ElfContextMenuSubTrigger>
        <ElfContextMenuSubContent>
          <ElfContextMenuRadioGroup :model-value="wire.color" @update:model-value="patchWire(wire.id, { color: String($event) })">
            <ElfContextMenuRadioItem v-for="c in wireColorChoices(project, wire.id)" :key="c.id" :value="c.id">
              <span class="mr-2 inline-block size-3 border border-border align-middle" :style="{ background: `var(--color-wire-${c.id})` }" />{{ L(c.name, c.en) }}
            </ElfContextMenuRadioItem>
          </ElfContextMenuRadioGroup>
        </ElfContextMenuSubContent>
      </ElfContextMenuSub>
      <ElfContextMenuSub>
        <ElfContextMenuSubTrigger>{{ L('Kalınlık (AWG)', 'Gauge (AWG)') }}</ElfContextMenuSubTrigger>
        <ElfContextMenuSubContent>
          <ElfContextMenuRadioGroup :model-value="String(wire.awg)" @update:model-value="patchWire(wire.id, { awg: Number($event) })">
            <ElfContextMenuRadioItem v-for="a in wireAwgOptions(project, wire)" :key="a" :value="String(a)">{{ a }} AWG</ElfContextMenuRadioItem>
          </ElfContextMenuRadioGroup>
        </ElfContextMenuSubContent>
      </ElfContextMenuSub>
      <ElfContextMenuSeparator />
      <template v-if="splicing?.why">
        <ElfContextMenuLabel class="text-xs font-normal text-muted-foreground">{{ L('Ek yapılamaz:', 'Cannot splice:') }} {{ splicing.why }}</ElfContextMenuLabel>
      </template>
      <template v-else>
        <ElfContextMenuItem @select="splice(wire.id, routeOf, at)">{{ L('Ek yap', 'Splice') }}<ElfContextMenuShortcut>{{ splicing?.name }}</ElfContextMenuShortcut></ElfContextMenuItem>
        <ElfContextMenuItem v-if="splicing?.pair" @select="splice(wire.id, routeOf, at, { pair: true })">{{ L('Çifte ek yap', 'Splice the pair') }}</ElfContextMenuItem>
        <ElfContextMenuItem @select="branch">{{ L('Buradan kablo çek', 'Run a wire from here') }}</ElfContextMenuItem>
      </template>
      <ElfContextMenuSeparator />
      <ElfContextMenuItem variant="destructive" @select="deleteSelection()">{{ L('Sil', 'Delete') }}<ElfContextMenuShortcut class="sim-key">Delete</ElfContextMenuShortcut></ElfContextMenuItem>
    </template>

    <template v-else-if="t.kind === 'zone' && zone">
      <ElfContextMenuItem @select="edit('zone', zone.id)">{{ L('Yeniden adlandır', 'Rename') }}</ElfContextMenuItem>
      <ElfContextMenuSub>
        <ElfContextMenuSubTrigger>{{ L('Renk', 'Colour') }}</ElfContextMenuSubTrigger>
        <ElfContextMenuSubContent>
          <ElfContextMenuRadioGroup :model-value="zone.color ?? 'slate'" @update:model-value="recolorZone(zone.id, $event as (typeof ZONE_COLORS)[number])">
            <ElfContextMenuRadioItem v-for="c in ZONE_COLORS" :key="c" :value="c">
              <span class="mr-2 inline-block size-3" :style="{ background: `var(--color-zone-${c})` }" />{{ zoneName(c) }}
            </ElfContextMenuRadioItem>
          </ElfContextMenuRadioGroup>
        </ElfContextMenuSubContent>
      </ElfContextMenuSub>
      <ElfContextMenuItem v-if="!guideOpen" @select="isolateSelection()">{{ L('İzole et', 'Isolate') }}<ElfContextMenuShortcut class="sim-key">I</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuItem @select="pick(nodesInZone(project, zone.id), notesInZone(project, zone.id))">{{ L('İçindekileri seç', 'Select contents') }}</ElfContextMenuItem>
      <ElfContextMenuItem v-if="outgoing.some(w => !w.virtual)" @select="setOutgoingVirtual(group, true)">{{ L('Dışarı çıkan kabloları sanal yap', 'Make outgoing wires virtual') }}</ElfContextMenuItem>
      <ElfContextMenuItem v-if="outgoing.some(w => w.virtual)" @select="setOutgoingVirtual(group, false)">{{ L('Dışarı çıkan kabloları normal yap', 'Make outgoing wires normal') }}</ElfContextMenuItem>
      <ElfContextMenuSeparator />
      <ElfContextMenuItem variant="destructive" @select="deleteSelection()">{{ L('Sil', 'Delete') }}<ElfContextMenuShortcut class="sim-key">Delete</ElfContextMenuShortcut></ElfContextMenuItem>
    </template>

    <template v-else-if="t.kind === 'note' && note">
      <ElfContextMenuItem @select="edit('note', note.id)">{{ L('Düzenle', 'Edit') }}</ElfContextMenuItem>
      <ElfContextMenuSub>
        <ElfContextMenuSubTrigger>{{ L('Renk', 'Colour') }}</ElfContextMenuSubTrigger>
        <ElfContextMenuSubContent>
          <ElfContextMenuRadioGroup :model-value="note.color ?? 'amber'" @update:model-value="recolorNote(note.id, $event as (typeof ZONE_COLORS)[number])">
            <ElfContextMenuRadioItem v-for="c in ZONE_COLORS" :key="c" :value="c">
              <span class="mr-2 inline-block size-3" :style="{ background: `var(--color-zone-${c})` }" />{{ zoneName(c) }}
            </ElfContextMenuRadioItem>
          </ElfContextMenuRadioGroup>
        </ElfContextMenuSubContent>
      </ElfContextMenuSub>
      <ElfContextMenuItem @select="duplicate()">{{ L('Çoğalt', 'Duplicate') }}<ElfContextMenuShortcut class="sim-key">Ctrl+D</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuSeparator />
      <ElfContextMenuItem variant="destructive" @select="deleteSelection()">{{ L('Sil', 'Delete') }}<ElfContextMenuShortcut class="sim-key">Delete</ElfContextMenuShortcut></ElfContextMenuItem>
    </template>

    <template v-else-if="t.kind === 'canvas'">
      <ElfContextMenuItem :disabled="!canPaste()" @select="paste(undefined, cellOf(at))">{{ L('Yapıştır', 'Paste') }}<ElfContextMenuShortcut class="sim-key">Ctrl+V</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuSub>
        <ElfContextMenuSubTrigger>{{ L('Alan ekle', 'Add zone') }}</ElfContextMenuSubTrigger>
        <ElfContextMenuSubContent>
          <ElfContextMenuItem v-for="z in ZONE_PRESETS" :key="z.name" @select="newZone(z)">
            <span class="mr-2 inline-block size-2.5" :style="{ background: `var(--color-zone-${z.color})` }" />{{ presetName(z) }}
          </ElfContextMenuItem>
        </ElfContextMenuSubContent>
      </ElfContextMenuSub>
      <ElfContextMenuItem @select="newNote">{{ L('Not ekle', 'Add note') }}</ElfContextMenuItem>
      <ElfContextMenuSeparator />
      <ElfContextMenuItem :disabled="!project.nodes.length" @select="selectAll">{{ L('Tümünü seç', 'Select all') }}<ElfContextMenuShortcut class="sim-key">Ctrl+A</ElfContextMenuShortcut></ElfContextMenuItem>
      <ElfContextMenuItem @select="emit('fit')">{{ L('Sığdır', 'Fit') }}<ElfContextMenuShortcut class="sim-key">F</ElfContextMenuShortcut></ElfContextMenuItem>
    </template>
  </ElfContextMenuContent>
</template>
