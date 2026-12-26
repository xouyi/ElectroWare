<script setup lang="ts">
// The "connections" tab: every part, what feeds it and where each of its wires goes (see shared/registry.ts).
import { registry } from '../../shared/registry'

const emit = defineEmits<{ focus: [id: string] }>()
const { project } = useProject()
const query = ref('')
const rows = computed(() => registry(project.value, uiLang.value))
const shown = computed(() => {
  const q = query.value.trim().toLocaleLowerCase(uiLang.value)
  if (!q) return rows.value
  return rows.value.filter(r => [r.name, r.type, r.power, ...r.links.flatMap(l => [l.pin, l.to])].some(t => t.toLocaleLowerCase(uiLang.value).includes(q)))
})
</script>

<template>
  <div class="flex h-full flex-col bg-background text-sm">
    <div class="flex shrink-0 items-center gap-3 border-b border-border p-3">
      <h2 class="font-semibold">{{ L('Bağlantı tablosu', 'Connections') }}</h2>
      <ElfInput v-model="query" class="h-8 max-w-64" :placeholder="L('Parça, pin ya da kanal ara…', 'Search a part, pin or channel…')" :aria-label="L('Tabloda ara', 'Search the table')" />
      <span class="text-xs text-muted-foreground">{{ L(`${shown.length} parça`, `${shown.length} ${shown.length === 1 ? 'part' : 'parts'}`) }}</span>
    </div>
    <p v-if="!rows.length" class="p-3 text-muted-foreground">{{ L('Tuvalde parça yok.', 'No parts on the canvas.') }}</p>
    <div v-else class="min-h-0 flex-1 overflow-auto">
      <table class="w-full border-collapse text-left">
        <thead class="sticky top-0 bg-background text-xs uppercase text-muted-foreground">
          <tr>
            <th class="border-b border-border px-3 py-2 font-semibold">{{ L('Parça', 'Part') }}</th>
            <th class="border-b border-border px-3 py-2 font-semibold">CAN ID</th>
            <th class="border-b border-border px-3 py-2 font-semibold">{{ L('Besleme', 'Fed from') }}</th>
            <th class="border-b border-border px-3 py-2 font-semibold">{{ L('Pin → nereye', 'Pin → goes to') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in shown" :key="r.id" class="align-top hover:bg-accent/40">
            <td class="border-b border-border px-3 py-2">
              <button type="button" class="text-left font-medium underline-offset-2 hover:underline" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', r.id)">{{ r.name }}</button>
              <div v-if="r.type !== r.name" class="text-xs text-muted-foreground">{{ r.type }}</div>
            </td>
            <td class="border-b border-border px-3 py-2 font-mono tabular-nums">{{ r.canId ?? '—' }}</td>
            <td class="border-b border-border px-3 py-2 whitespace-nowrap">{{ r.power || '—' }}</td>
            <td class="border-b border-border px-3 py-2">
              <span v-if="!r.links.length" class="text-muted-foreground">{{ L('kablo yok', 'no wires') }}</span>
              <ul v-else class="grid grid-cols-[auto_1fr] gap-x-2 font-mono text-xs leading-5">
                <template v-for="l in r.links" :key="l.wireId + l.pin">
                  <li class="contents"><span class="whitespace-nowrap">{{ l.pin }}</span><span class="text-muted-foreground">→ {{ l.to }}</span></li>
                </template>
              </ul>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
