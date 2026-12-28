<script setup lang="ts">
import { suggestFuses as suggested } from '../../shared/engine/fuses'
import { manualChecks2027 } from '../../shared/engine/rules/season'
import { RULESETS } from '../../shared/project'

const emit = defineEmits<{ focus: [nodeId: string] }>()
const { findings, project, setRuleset, suggestFuses } = useProject()
// Offered while findings are listed and some wired channel still has no fuse.
const canSuggest = computed(() => !!findings.value?.length && suggested(project.value) !== project.value)

const errors = computed(() => findings.value?.filter(f => f.severity === 'error').length ?? 0)
const warnings = computed(() => (findings.value?.length ?? 0) - errors.value)
</script>

<template>
  <div class="flex flex-col gap-2 text-sm">
    <div role="group" :aria-label="L('Kural sezonu', 'Rule season')" class="flex items-center gap-1">
      <span class="mr-1 text-xs text-muted-foreground">{{ L('Sezon', 'Season') }}</span>
      <ElfButton v-for="r in RULESETS" :key="r" size="sm" class="h-7 pointer-coarse:h-11" :variant="project.ruleset === r ? 'default' : 'outline'" :aria-pressed="project.ruleset === r" @click="setRuleset(r)">{{ r }}</ElfButton>
    </div>
    <details v-if="project.ruleset === '2027'" class="border border-border p-2 text-xs text-muted-foreground">
      <summary class="cursor-pointer">{{ L('2027 kuralları önizlemedir; kesin kılavuz 9 Ocak 2027’de. Çizimden denetlenemeyenler:', 'The 2027 rules are a preview; the final manual comes out on January 9, 2027. What the drawing cannot show:') }}</summary>
      <ul class="mt-1 list-disc pl-4">
        <li v-for="c in manualChecks2027(L)" :key="c">{{ c }}</li>
      </ul>
    </details>
    <p v-if="!findings" class="text-xs text-muted-foreground">{{ L('Devreyi denetlemek için üstteki "Doğrula" düğmesine bas.', 'Press “Check” above to verify the circuit.') }}</p>
    <ElfBadge v-else-if="!project.nodes.length" variant="secondary" class="self-start">{{ L('Tuval boş', 'The canvas is empty') }}</ElfBadge>
    <ElfBadge v-else-if="!findings.length" variant="success" class="self-start">{{ L('Devre temel kontrollerden geçti', 'The circuit passes the basic checks') }}</ElfBadge>
    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <ElfBadge variant="destructive">{{ errors }} {{ L('hata', 'errors') }}</ElfBadge>
        <ElfBadge variant="warning">{{ warnings }} {{ L('uyarı', 'warnings') }}</ElfBadge>
        <ElfButton v-if="canSuggest" variant="outline" size="sm" class="ml-auto" :title="L('Kablolu ve sigortası boş her kanala yüküne uygun sigortayı takar', 'Puts a suitable fuse in every wired channel that has none')" @click="suggestFuses">{{ L('Önerilen sigortaları tak', 'Fit suggested fuses') }}</ElfButton>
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
            <span class="block font-mono text-xs text-muted-foreground">{{ f.rule === 'iyi-uygulama' ? L('iyi-uygulama', 'best practice') : f.rule }}</span>
            {{ f.message }}
          </button>
        </li>
      </ul>
    </template>
  </div>
</template>
