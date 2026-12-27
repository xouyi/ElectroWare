<script setup lang="ts">
// The "Connections" overlay: the connection table (shared/registry.ts) and the power, CAN and cut-list tables.
import { registry } from '../../shared/registry'

const emit = defineEmits<{ focus: [id: string] }>()
const { project } = useProject()
const query = ref('')
const tab = ref('connections')
const TABS = computed(() => [['connections', L('Bağlantılar', 'Connections')], ['power', L('Güç', 'Power')], ['can', 'CAN'], ['cut', L('Kesim listesi', 'Cut list')]] as const)
const rows = computed(() => registry(project.value, uiLang.value))
const shown = computed(() => {
  const q = query.value.trim().toLocaleLowerCase(uiLang.value)
  if (!q) return rows.value
  return rows.value.filter(r => [r.name, r.type, r.power, ...r.links.flatMap(l => [l.pin, l.to])].some(t => t.toLocaleLowerCase(uiLang.value).includes(q)))
})
</script>

<template>
  <ElfTabs v-model="tab" class="flex h-full flex-col gap-0 bg-background text-sm">
    <div class="flex shrink-0 flex-wrap items-center gap-2 border-b border-border p-2">
      <ElfTabsList class="pointer-coarse:h-12" :aria-label="L('Tablolar', 'Tables')">
        <ElfTabsTrigger v-for="[id, label] in TABS" :key="id" :value="id" class="pointer-coarse:min-h-11">{{ label }}</ElfTabsTrigger>
      </ElfTabsList>
      <template v-if="tab === 'connections'">
        <ElfInput v-model="query" class="h-8 w-44 pointer-coarse:h-11 lg:w-64" :placeholder="L('Parça, pin ya da kanal ara…', 'Search a part, pin or channel…')" :aria-label="L('Tabloda ara', 'Search the table')" />
        <span class="text-xs text-muted-foreground">{{ L(`${shown.length} parça`, `${shown.length} ${shown.length === 1 ? 'part' : 'parts'}`) }}</span>
      </template>
    </div>
    <ElfTabsContent value="power" class="min-h-0 overflow-auto">
      <PowerTable @focus="emit('focus', $event)" />
    </ElfTabsContent>
    <ElfTabsContent value="can" class="min-h-0 overflow-auto">
      <CanTable @focus="emit('focus', $event)" />
    </ElfTabsContent>
    <ElfTabsContent value="cut" class="min-h-0 overflow-auto">
      <CutListTable @focus="emit('focus', $event)" />
    </ElfTabsContent>
    <ElfTabsContent value="connections" class="min-h-0 overflow-auto">
      <p v-if="!rows.length" class="p-3 text-muted-foreground">{{ L('Tuvalde parça yok.', 'No parts on the canvas.') }}</p>
      <table v-else class="w-full border-collapse text-left">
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
    </ElfTabsContent>
  </ElfTabs>
</template>
