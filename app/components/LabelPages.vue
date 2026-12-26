<script setup lang="ts">
// Print-only pages of the "wire labels" export: A4 portrait, one cut-out label per wire end (see shared/labels.ts).
import type { WireLabel } from '../../shared/labels'

defineProps<{ labels: WireLabel[]; name: string }>()
useHead({
  style: [{
    key: 'label-page',
    // The app's dark colour scheme would paint the paper's margin.
    innerHTML: '@media print { :root, body, :has(> #label-pages) { background: #fff !important; color-scheme: light !important; } } @page { size: A4 portrait; margin: 10mm; }',
  }],
})
</script>

<template>
  <article id="label-pages" class="hidden bg-white text-black print:block">
    <h1 class="text-sm font-semibold">{{ name }} — {{ L('Kablo etiketleri', 'Wire labels') }}</h1>
    <p class="mb-2 text-[8pt]">{{ L('Kesik çizgiden kes; her kablonun iki etiketi yan yanadır. Etiketi, üstünde kalın yazan uca sar ve şeffaf bantla kapla.', 'Cut along the dashed lines; the two labels of a wire sit side by side. Wrap each label around the end named in bold and cover it with clear tape.') }}</p>
    <div class="grid grid-cols-4">
      <div v-for="l in labels" :key="l.id" class="flex h-[17mm] break-inside-avoid flex-col justify-center overflow-hidden border border-dashed border-black px-1 text-[7pt] leading-tight">
        <strong class="truncate text-[8pt]">{{ l.here }}</strong>
        <span class="truncate">→ {{ l.there }}</span>
        <span class="line-clamp-2">{{ l.note.replace('CAN ID ', 'CAN\u00A0ID\u00A0') }}</span>
      </div>
    </div>
  </article>
</template>
