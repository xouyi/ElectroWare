<script setup lang="ts">
import { suggestFuses as suggested } from '../../shared/engine/fuses'

const emit = defineEmits<{ focus: [nodeId: string] }>()
const { findings, project, suggestFuses } = useProject()
// Offered while findings are listed and some wired channel still has no fuse.
const canSuggest = computed(() => !!findings.value?.length && suggested(project.value) !== project.value)

const errors = computed(() => findings.value?.filter(f => f.severity === 'error').length ?? 0)
const warnings = computed(() => (findings.value?.length ?? 0) - errors.value)
</script>

<template>
  <div class="flex flex-col gap-2 text-sm">
    <p v-if="!findings" class="text-xs text-muted-foreground">Devreyi denetlemek için üstteki "Doğrula" düğmesine basın.</p>
    <ElfBadge v-else-if="!project.nodes.length" variant="secondary" class="self-start">Tuval boş</ElfBadge>
    <ElfBadge v-else-if="!findings.length" variant="success" class="self-start">Devre temel kontrollerden geçti</ElfBadge>
    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <ElfBadge variant="destructive">{{ errors }} hata</ElfBadge>
        <ElfBadge variant="warning">{{ warnings }} uyarı</ElfBadge>
        <ElfButton v-if="canSuggest" variant="outline" size="sm" class="ml-auto" title="Kablolu ve sigortası boş her kanala yüküne uygun sigortayı takar" @click="suggestFuses">Önerilen sigortaları tak</ElfButton>
      </div>
      <ul class="flex flex-col gap-1">
        <li v-for="(f, i) in findings" :key="i">
          <button
            type="button"
            class="w-full border border-border p-2 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
            :class="f.severity === 'error' ? 'border-l-2 border-l-destructive' : 'border-l-2 border-l-warning'"
            :disabled="!f.nodeIds.length"
            @click="f.nodeIds[0] && emit('focus', f.nodeIds[0])"
          >
            <span class="block font-mono text-xs text-muted-foreground">{{ f.rule }}</span>
            {{ f.message }}
          </button>
        </li>
      </ul>
    </template>
  </div>
</template>
