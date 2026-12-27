<script setup lang="ts">
// What the keyboard does to a selection, as buttons under a finger.
const props = defineProps<{ slim?: boolean }>()
const { selection, picked, rotateNode, duplicate, deleteSelection, toggleIsolation } = useProject()
const { open: guideOpen } = useGuide()
const { panel } = useDraw()

const actions = computed(() => {
  const s = selection.value, { nodes, notes } = picked()
  if (!nodes.length && !notes.length && !s.wireId && !s.zoneId) return []
  return [
    s.nodeId && { label: L('Döndür', 'Rotate'), icon: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', run: () => rotateNode(s.nodeId!) },
    (nodes.length || notes.length) && { label: L('Çoğalt', 'Duplicate'), icon: 'M9 9h11v11H9zM5 15H4V4h11v1', run: () => duplicate() },
    { label: L('Sil', 'Delete'), icon: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', run: () => deleteSelection() },
    nodes.length && !guideOpen.value && { label: L('İzole et', 'Isolate'), icon: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M10 10h4v4h-4z', run: () => toggleIsolation() },
    props.slim && { label: L('Düzenle', 'Edit'), icon: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', run: () => { panel.value = 'selection' } },
  ].filter(a => !!a) as { label: string; icon: string; run: () => void }[]
})
</script>

<template>
  <!-- Centred, but never over the zoom bar at the bottom left; without the compact shell it sits above the minimap row. -->
  <div
    v-if="actions.length"
    data-export-skip
    data-overlay
    role="toolbar"
    :aria-label="L('Seçim', 'Selection')"
    class="absolute z-20 flex border border-border bg-background"
    :class="slim ? 'bottom-2 left-[max(13rem,calc(50%-7rem))]' : 'bottom-14 left-1/2 -translate-x-1/2'"
  >
    <button v-for="a in actions" :key="a.label" type="button" class="flex size-11 items-center justify-center hover:bg-accent" :aria-label="a.label" @click="a.run">
      <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="a.icon" /></svg>
    </button>
  </div>
</template>
