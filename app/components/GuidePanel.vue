<script setup lang="ts">
import { downloadUrl, slug } from '../utils/exportDiagram'
import { guideMarkdown, stripText, usedSources } from '../../shared/guide'
import type { GuideEnd } from '../../shared/guide'

const emit = defineEmits<{ print: [] }>()
const { project, findings } = useProject()
const { open, printGuide, index, steps, done, toggle } = useGuide()

const at = computed(() => Math.min(index.value, steps.value.length - 1))
const step = computed(() => steps.value[at.value]!)
const real = computed(() => steps.value[0]?.id !== 'empty')
const sources = computed(() => usedSources(steps.value))
const ticked = computed(() => step.value.items.filter(i => done.value.has(i.id)).length)

// Highlight the step's parts and wires through the findings outline; hand the findings back when the panel closes.
const saved = findings.value
watch(step, (s) => {
  findings.value = real.value ? [{ severity: 'warning', rule: 'rehber', message: s.title, nodeIds: s.nodeIds, wireIds: s.wireIds }] : saved
}, { immediate: true })
onBeforeUnmount(() => { if (findings.value?.[0]?.rule === 'rehber') findings.value = saved })

const go = (d: number) => { index.value = Math.max(0, Math.min(steps.value.length - 1, at.value + d)) }
const mm2 = (n: number) => String(n).replace('.', ',')
const endLine = (e: GuideEnd) => `${e.terminal} — ${stripText(e)}${e.note ? ` (${e.note})` : ''}`

function download() {
  const url = URL.createObjectURL(new Blob([guideMarkdown(project.value.name, steps.value, done.value)], { type: 'text/markdown' }))
  downloadUrl(url, `${slug(project.value.name)}-rehber.md`)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function printNow() {
  printGuide.value = true
  emit('print')
}
</script>

<template>
  <section class="flex min-h-0 flex-col" aria-label="Kurulum rehberi">
    <div class="flex items-center gap-2 border-b border-border p-3">
      <h2 class="text-xs font-semibold uppercase text-muted-foreground">Kurulum rehberi</h2>
      <span v-if="real" class="ml-auto font-mono text-xs text-muted-foreground" aria-live="polite">{{ at + 1 }} / {{ steps.length }}</span>
      <ElfButton variant="ghost" size="sm" :class="real ? '' : 'ml-auto'" @click="open = false">Kapat</ElfButton>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto p-3">
      <h3 class="text-sm font-semibold">{{ step.title }}</h3>
      <p v-if="step.intro" class="mt-1 text-xs text-muted-foreground">{{ step.intro }}</p>
      <p v-if="real" class="mt-1 text-xs text-muted-foreground">{{ ticked }} / {{ step.items.length }} tamam</p>

      <ul class="mt-3 flex flex-col gap-2">
        <li v-for="it in step.items" :key="it.id" class="flex gap-2 border border-border p-2 text-sm">
          <ElfCheckbox class="mt-0.5" :model-value="done.has(it.id)" :aria-label="`Yaptım: ${it.text}`" @update:model-value="toggle(it.id, $event === true)" />
          <div class="min-w-0 flex-1">
            <p :class="done.has(it.id) ? 'text-muted-foreground line-through' : ''">{{ it.text }}</p>
            <template v-if="it.wire">
              <p class="mt-1 flex items-center gap-2 text-xs">
                <span class="inline-block h-2 w-5 border border-border" :style="{ background: `var(--color-wire-${it.wire.color}, ${it.wire.color})` }" />
                {{ it.wire.colorName }}, {{ it.wire.awg }} AWG ({{ mm2(it.wire.mm2) }} mm²)<template v-if="it.wire.lengthCm">, yaklaşık {{ it.wire.lengthCm }} cm</template>
              </p>
              <p class="mt-1 text-xs text-muted-foreground"><span class="font-medium text-foreground">Başlangıç ucu:</span> {{ endLine(it.wire.from) }}</p>
              <p class="mt-1 text-xs text-muted-foreground"><span class="font-medium text-foreground">Bitiş ucu:</span> {{ endLine(it.wire.to) }}</p>
            </template>
          </div>
        </li>
      </ul>

      <template v-if="real && at === steps.length - 1">
        <h3 class="mt-4 text-xs font-semibold uppercase text-muted-foreground">Kaynaklar</h3>
        <ul class="mt-1 flex flex-col gap-1 text-xs">
          <li v-for="s in sources" :key="s.id"><a :href="s.url" target="_blank" rel="noopener noreferrer" class="underline">{{ s.title }}</a></li>
        </ul>
      </template>
    </div>

    <div class="flex flex-col gap-2 border-t border-border p-3">
      <div v-if="real" class="flex gap-2">
        <ElfButton variant="outline" size="sm" class="flex-1" :disabled="at === 0" @click="go(-1)">Önceki</ElfButton>
        <ElfButton size="sm" class="flex-1" :disabled="at === steps.length - 1" @click="go(1)">Sonraki</ElfButton>
      </div>
      <div v-if="real" class="flex items-center gap-2">
        <label class="flex items-center gap-2 text-xs text-muted-foreground"><ElfSwitch v-model="printGuide" size="sm" />Yazdırmaya ekle</label>
        <ElfButton variant="outline" size="sm" class="ml-auto" @click="printNow">Yazdır</ElfButton>
        <ElfButton variant="outline" size="sm" @click="download">Rehberi indir (.md)</ElfButton>
      </div>
    </div>
  </section>
</template>
