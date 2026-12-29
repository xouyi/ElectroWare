<script setup lang="ts">
import { suggestFuses as suggested } from '../../shared/engine/fuses'
import { manualChecks2027 } from '../../shared/engine/rules/season'

const emit = defineEmits<{ focus: [nodeId: string] }>()
const { findings, project, suggestFuses } = useProject()
// Offered while findings are listed and some wired channel still has no fuse.
const canSuggest = computed(() => !!findings.value?.length && suggested(project.value) !== project.value)

const errors = computed(() => findings.value?.filter(f => f.severity === 'error').length ?? 0)
const warnings = computed(() => (findings.value?.length ?? 0) - errors.value)
</script>

<template>
  <div class="flex flex-col gap-2 text-sm">
    <details class="border border-border p-2 text-xs text-muted-foreground">
      <summary class="cursor-pointer">{{ L('2027 kurallarına göre denetlenir', 'Checked against the 2027 rules') }}</summary>
      <dl class="mt-2 grid gap-1">
        <dt class="font-mono">{{ L('2027 önizlemesi', '2027 preview') }}</dt>
        <dd class="mb-1">{{ L('FIRST’ün 2027 için duyurduğu kural.', 'A rule FIRST has announced for 2027.') }}</dd>
        <dt class="font-mono">{{ L('R609 (2026) gibi', 'Such as R609 (2026)') }}</dt>
        <dd>{{ L('2027 metni henüz yayınlanmadı; 2026 kuralı aynen sürüyor sayılır.', 'The 2027 text is not out yet; the 2026 rule is taken to stay as it is.') }}</dd>
      </dl>
      <p class="mt-2">{{ L('Kesin kılavuz 9 Ocak 2027’de. Çizimden denetlenemeyenler:', 'The final manual comes out on January 9, 2027. What the drawing cannot show:') }}</p>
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
