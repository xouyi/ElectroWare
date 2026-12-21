<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { catalog } from '../../shared/catalog'
import type { DeviceDef } from '../../shared/catalog'

const { addNode } = useProject()
const { vueFlowRef, screenToFlowCoordinate } = useVueFlow('sim')
const query = ref('')

const GROUPS = [
  { id: 'power', title: 'Güç' },
  { id: 'control', title: 'Kontrol' },
  { id: 'motor', title: 'Motor' },
  { id: 'sensor', title: 'Sensör' },
  { id: 'connection', title: 'Bağlantı' },
] as const

// The catalog has no "connection" category: junctions and terminators are listed there instead.
const groupOf = (d: DeviceDef) => (d.role === 'junction' || d.role === 'terminator' ? 'connection' : d.category)

const groups = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('tr')
  const all = Object.values(catalog).filter(d => !q || d.name.toLocaleLowerCase('tr').includes(q))
  return GROUPS.map(g => ({ ...g, items: all.filter(d => groupOf(d) === g.id) })).filter(g => g.items.length)
})

function onDragStart(e: DragEvent, id: string) {
  e.dataTransfer?.setData('application/x-sim-device', id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}

/** Keyboard and click alternative to dragging: drops the part in the middle of the visible canvas. */
function addAtCenter(d: DeviceDef) {
  const r = vueFlowRef.value?.getBoundingClientRect()
  const p = r ? screenToFlowCoordinate({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 }
  addNode(d.id, Math.round(p.x / 16 - d.width / 2), Math.round(p.y / 16 - d.height / 2))
}
</script>

<template>
  <div class="flex min-h-0 flex-col gap-3">
    <h2 class="text-xs font-semibold uppercase text-muted-foreground">Parçalar</h2>
    <ElfInput v-model="query" type="search" placeholder="Ara..." aria-label="Parça ara" />
    <div class="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1">
      <section v-for="g in groups" :key="g.id" class="flex flex-col gap-1">
        <h3 class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{{ g.title }}</h3>
        <button
          v-for="d in g.items"
          :key="d.id"
          type="button"
          draggable="true"
          class="flex cursor-grab items-center gap-2 border border-border bg-card px-2 py-1.5 text-left text-sm hover:border-outline hover:bg-accent active:cursor-grabbing"
          :title="`${d.name} — sürükleyin ya da tıklayın`"
          @dragstart="onDragStart($event, d.id)"
          @click="addAtCenter(d)"
        >
          <span class="min-w-0 flex-1 truncate">{{ d.name }}</span>
          <span class="font-mono text-[10px] text-muted-foreground">{{ d.width }}×{{ d.height }}</span>
        </button>
      </section>
      <p v-if="!groups.length" class="text-sm text-muted-foreground">Eşleşen parça yok.</p>
    </div>
  </div>
</template>
