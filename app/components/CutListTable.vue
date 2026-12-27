<script setup lang="ts">
// Every wire with its cut length (see shared/cutList.ts).
import { lengthNote, lengthUnits } from '../../shared/bom'
import { cutList, cutListCsv } from '../../shared/cutList'
import type { Pt } from '../../shared/route'
import { downloadUrl, slug } from '../utils/exportDiagram'

const emit = defineEmits<{ focus: [id: string] }>()
const { project } = useProject()
const { unit } = useSettings()
// The paths as the canvas draws them, so lengths match the parts list.
const routes = inject<() => Map<string, Pt[]>>('canvas-routes', () => new Map())
const list = computed(() => cutList(project.value, routes(), uiLang.value))
const u = computed(() => lengthUnits(unit.value, uiLang.value))

function download() {
  const url = URL.createObjectURL(new Blob([cutListCsv(list.value, unit.value, uiLang.value)], { type: 'text/csv;charset=utf-8' }))
  downloadUrl(url, `${slug(project.value.name)}-${L('kesim-listesi', 'cut-list')}.csv`)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <p v-if="!list.rows.length" class="p-3 text-muted-foreground">{{ L('Henüz kablo yok.', 'No wires yet.') }}</p>
  <template v-else>
    <div class="flex flex-wrap items-start gap-x-8 gap-y-3 border-b border-border p-3">
      <table v-if="list.groups.length" class="text-left tabular-nums">
        <thead class="text-xs uppercase text-muted-foreground">
          <tr><th class="pr-4">AWG</th><th class="pr-4">{{ L('Renk', 'Colour') }}</th><th class="pr-4">{{ L('Adet', 'Qty') }}</th><th>{{ L('Toplam', 'Total') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="g in list.groups" :key="`${g.awg} ${g.color}`"><td class="pr-4">{{ g.awg }}</td><td class="pr-4">{{ g.color }}</td><td class="pr-4">{{ g.count }}</td><td>{{ u.groupOf(g.mm) }} {{ u.group }}</td></tr>
        </tbody>
      </table>
      <ul class="flex flex-col gap-1">
        <li v-for="w in list.wagos" :key="w.name">{{ w.count }} × {{ w.name }}</li>
        <li v-if="list.rings">{{ L(`${list.rings} halka pabuç`, `${list.rings} ring terminals`) }}</li>
        <li v-if="list.cables" class="text-muted-foreground">{{ L(`${list.cables} hazır kablo (toplamlara girmez)`, `${list.cables} ready-made ${list.cables === 1 ? 'cable' : 'cables'} (not in the totals)`) }}</li>
      </ul>
      <ElfButton variant="outline" size="sm" class="pointer-coarse:h-11" @click="download">CSV</ElfButton>
    </div>
    <p class="px-3 py-1 text-xs text-muted-foreground">{{ lengthNote(unit, uiLang) }}</p>
    <table class="w-full border-collapse text-left">
      <thead class="sticky top-0 bg-background text-xs uppercase text-muted-foreground">
        <tr>
          <th v-for="h in [L('Nereden → nereye', 'From → to'), L('Renk', 'Colour'), 'AWG', L('Kesim boyu', 'Cut length'), ...(list.rings ? [L('Pabuç', 'Rings')] : [])]" :key="h" class="border-b border-border px-3 py-2 font-semibold">{{ h }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in list.rows" :key="r.id" class="align-middle hover:bg-accent/40">
          <td class="border-b border-border px-3 py-1">
            <button type="button" class="text-left underline-offset-2 hover:underline pointer-coarse:min-h-11" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', r.fromId)">{{ r.from }}</button>
            <span class="px-1 text-muted-foreground">→</span>
            <button type="button" class="text-left underline-offset-2 hover:underline pointer-coarse:min-h-11" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', r.toId)">{{ r.to }}</button>
          </td>
          <td class="border-b border-border px-3 py-1">{{ r.color }}</td>
          <td class="border-b border-border px-3 py-1 font-mono tabular-nums">{{ r.awg ?? '—' }}</td>
          <td class="whitespace-nowrap border-b border-border px-3 py-1 font-mono tabular-nums">{{ u.groupOf(r.mm) }} {{ u.group }}</td>
          <td v-if="list.rings" class="border-b border-border px-3 py-1 font-mono tabular-nums">{{ r.rings || '' }}</td>
        </tr>
      </tbody>
    </table>
  </template>
</template>
