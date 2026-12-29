<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { PALETTE_GROUPS, catalog, paletteGroup, shortOf } from '../../shared/catalog'
import type { DeviceDef } from '../../shared/catalog'
import type { Clip } from '../../shared/group'
import { freeMxpHost, mxpSeat } from '../../shared/mxp'
import { freeSpot } from '../../shared/project'
import { templates } from '../../shared/templates'

const { addNode, paste, project } = useProject()
const { armed, armZone, armNote } = useDraw()
const { vueFlowRef, screenToFlowCoordinate } = useVueFlow('sim')
const query = ref('')
// A part was added or a zone or note armed.
const emit = defineEmits<{ picked: [] }>()
const { touch } = useDevice()

const titles = (): Record<(typeof PALETTE_GROUPS)[number], string> =>
  ({ power: L('Güç', 'Power'), control: L('Kontrol', 'Control'), motor: L('Motor', 'Motors'), pneumatics: L('Pnömatik', 'Pneumatics'), sensor: L('Sensör', 'Sensors'), connection: L('Bağlantı', 'Connectors') })

const search = computed(() => query.value.trim().toLocaleLowerCase('tr'))
const readyGroups = computed(() => templates(uiLang.value).filter(t => !search.value || t.name.toLocaleLowerCase('tr').includes(search.value)))

const groups = computed(() => {
  const q = search.value
  const all = Object.values(catalog).filter(d => !q || [d.name, d.abbr, d.shortName].some(t => t?.toLocaleLowerCase('tr').includes(q)))
  return PALETTE_GROUPS.map(id => ({ id, title: titles()[id], items: all.filter(d => paletteGroup(d) === id) })).filter(g => g.items.length)
})

function onDragStart(e: DragEvent, id: string) {
  e.dataTransfer?.setData('application/x-sim-device', id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}

/** The cell at the middle of the visible canvas. */
function centerCell() {
  const r = vueFlowRef.value?.getBoundingClientRect()
  const p = r ? screenToFlowCoordinate({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 }
  return { x: p.x / 16, y: p.y / 16 }
}

/** Pasted like a copied selection: one undo step, left selected, clear of the parts already there. */
// "2 × Kraken X60 + CANcoder": what a tap will place.
function contents(c: Clip) {
  const counts = new Map<string, number>()
  for (const n of c.nodes) counts.set(shortOf(catalog[n.device])!, (counts.get(shortOf(catalog[n.device])!) ?? 0) + 1)
  return [...counts].map(([name, n]) => n > 1 ? `${n} × ${name}` : name).join(' + ')
}
function addTemplate(c: Clip) {
  paste(JSON.stringify(c), centerCell())
  emit('picked')
}

/** Keyboard and click alternative to dragging: drops the part near the middle of the visible canvas, beside the parts already there. */
function addAtCenter(d: DeviceDef) {
  const c = centerCell()
  // An MXP board goes straight onto a roboRIO with a free port.
  const board = { id: '', device: d.id, x: 0, y: 0, rotation: 0 as const }
  const host = freeMxpHost(project.value, board)
  const at = host ? mxpSeat(board, host) : freeSpot(project.value, d.id, Math.round(c.x - d.width / 2), Math.round(c.y - d.height / 2))
  addNode(d.id, at.x, at.y)
  emit('picked')
}
</script>

<template>
  <div class="flex min-h-0 flex-col gap-3">
    <h2 class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Parçalar', 'Parts') }}</h2>
    <ElfInput v-model="query" type="search" :placeholder="L('Ara...', 'Search...')" :aria-label="L('Parça ara', 'Search parts')" />
    <div class="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1">
      <section v-if="!query.trim()" class="flex flex-col gap-1">
        <h3 class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{{ L('Alanlar ve notlar', 'Zones and notes') }}</h3>
        <div class="grid grid-cols-2 gap-1">
          <button
            v-for="z in ZONE_PRESETS"
            :key="z.name"
            type="button"
            class="flex items-center gap-1.5 border border-border bg-card px-2 py-1.5 text-left text-sm hover:border-outline hover:bg-accent"
            :class="armed?.kind === 'zone' && armed.name === presetZoneName(z) ? 'border-primary' : ''"
            :title="L(`${presetName(z)}: tuvalde sürükleyerek çiz`, `${presetName(z)}: drag on the canvas to draw it`)"
            @click="armZone(presetZoneName(z), z.color)"
          >
            <span class="size-2.5 shrink-0" :style="{ background: `var(--color-zone-${z.color})` }" />
            <span class="min-w-0 flex-1 truncate">{{ presetName(z) }}</span>
          </button>
          <button
            type="button"
            class="col-span-2 flex items-center gap-1.5 border border-border bg-card px-2 py-1.5 text-left text-sm hover:border-outline hover:bg-accent"
            :class="armed?.kind === 'note' ? 'border-primary' : ''"
            :title="L('Not: tuvalde sürükleyerek çiz', 'Note: drag on the canvas to draw it')"
            @click="armNote()"
          >
            <span class="size-2.5 shrink-0 bg-primary" />
            <span class="min-w-0 flex-1 truncate">{{ L('Not ekle', 'Add note') }}</span>
          </button>
        </div>
      </section>
      <section v-if="readyGroups.length" data-templates class="flex flex-col gap-1">
        <h3 class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{{ L('Hazır gruplar', 'Templates') }}</h3>
        <div class="grid grid-cols-2 gap-1">
          <button
            v-for="t in readyGroups"
            :key="t.id"
            type="button"
            class="flex min-w-0 flex-col gap-0.5 border border-border bg-card p-1.5 text-left hover:border-outline hover:bg-accent"
            @click="addTemplate(t.clip)"
          >
            <span class="truncate text-xs leading-4">{{ t.name }}</span>
            <span class="line-clamp-2 text-[10px] leading-3 text-muted-foreground">{{ contents(t.clip) }}</span>
          </button>
        </div>
      </section>
      <section v-for="g in groups" :key="g.id" class="flex flex-col gap-1">
        <h3 class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{{ g.title }}</h3>
        <div class="grid grid-cols-2 gap-1">
          <button
            v-for="d in g.items"
            :key="d.id"
            type="button"
            :draggable="!touch"
            class="relative flex cursor-grab flex-col gap-1 border border-border bg-card p-1.5 text-left hover:border-outline hover:bg-accent active:cursor-grabbing"
            :title="touch ? d.name : L(`${d.name} — tıkla ya da tuvale sürükle`, `${d.name} — click or drag to the canvas`)"
            @dragstart="onDragStart($event, d.id)"
            @click="addAtCenter(d)"
          >
            <span class="flex h-14 items-center justify-center">
              <img v-if="d.image" :src="d.image" alt="" loading="lazy" draggable="false" class="max-h-full max-w-full object-contain">
              <span v-else class="font-mono text-xs text-muted-foreground">{{ d.abbr ?? d.width + '×' + d.height }}</span>
            </span>
            <span class="line-clamp-2 min-h-8 text-xs leading-4">{{ d.shortName ?? d.name }}</span>
            <span v-if="d.abbr || d.role === 'junction'" class="absolute right-1 top-1 border border-border bg-muted px-1 font-mono text-[10px] text-foreground">{{ d.role === 'junction' ? L(`${d.ports.length} giriş`, `${d.ports.length}-port`) : d.abbr }}</span>
          </button>
        </div>
      </section>
      <p v-if="!groups.length && !readyGroups.length" class="text-sm text-muted-foreground">{{ L('Eşleşen parça yok.', 'No matching part.') }}</p>
    </div>
  </div>
</template>
