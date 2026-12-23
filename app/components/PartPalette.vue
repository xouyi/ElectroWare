<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { PALETTE_GROUPS, catalog, paletteGroup } from '../../shared/catalog'
import type { DeviceDef } from '../../shared/catalog'
import { freeSpot } from '../../shared/project'

const { addNode, project } = useProject()
const { armed, armZone, armNote } = useDraw()
const { vueFlowRef, screenToFlowCoordinate } = useVueFlow('sim')
const query = ref('')

const titles = (): Record<(typeof PALETTE_GROUPS)[number], string> =>
  ({ power: L('Güç', 'Power'), control: L('Kontrol', 'Control'), motor: L('Motor', 'Motors'), sensor: L('Sensör', 'Sensors'), connection: L('Bağlantı', 'Connectors') })

const groups = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('tr')
  const all = Object.values(catalog).filter(d => !q || [d.name, d.abbr, d.shortName].some(t => t?.toLocaleLowerCase('tr').includes(q)))
  return PALETTE_GROUPS.map(id => ({ id, title: titles()[id], items: all.filter(d => paletteGroup(d) === id) })).filter(g => g.items.length)
})

function onDragStart(e: DragEvent, id: string) {
  e.dataTransfer?.setData('application/x-sim-device', id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}

/** Keyboard and click alternative to dragging: drops the part near the middle of the visible canvas, beside the parts already there. */
function addAtCenter(d: DeviceDef) {
  const r = vueFlowRef.value?.getBoundingClientRect()
  const p = r ? screenToFlowCoordinate({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 }
  const at = freeSpot(project.value, d.id, Math.round(p.x / 16 - d.width / 2), Math.round(p.y / 16 - d.height / 2))
  addNode(d.id, at.x, at.y)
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
      <section v-for="g in groups" :key="g.id" class="flex flex-col gap-1">
        <h3 class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{{ g.title }}</h3>
        <button
          v-for="d in g.items"
          :key="d.id"
          type="button"
          draggable="true"
          class="flex cursor-grab items-center gap-2 border border-border bg-card px-2 py-1.5 text-left text-sm hover:border-outline hover:bg-accent active:cursor-grabbing"
          :title="L(`${d.name} — tıkla ya da tuvale sürükle`, `${d.name} — click or drag to the canvas`)"
          @dragstart="onDragStart($event, d.id)"
          @click="addAtCenter(d)"
        >
          <span class="min-w-0 flex-1 truncate">{{ d.name }}</span>
          <span v-if="d.abbr" class="border border-border bg-muted px-1 font-mono text-[10px] text-foreground">{{ d.abbr }}</span>
          <span v-if="d.role === 'junction'" class="shrink-0 border border-border bg-muted px-1 font-mono text-[10px] text-foreground">{{ L(`${d.ports.length} giriş`, `${d.ports.length}-port`) }}</span>
          <span class="font-mono text-[10px] text-muted-foreground">{{ d.width }}×{{ d.height }}</span>
        </button>
      </section>
      <p v-if="!groups.length" class="text-sm text-muted-foreground">{{ L('Eşleşen parça yok.', 'No matching part.') }}</p>
    </div>
  </div>
</template>
