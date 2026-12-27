<script setup lang="ts">
import { downloadUrl, slug } from '../utils/exportDiagram'
import { guideMarkdown, stepLines, usedSources, wireLine } from '../../shared/guide'
import { currentItem, hasFocus } from '../../shared/guideFocus'

// `touch` is the phone view: finger-sized targets, and no print, download or close. `tools` brings print and download back.
const props = defineProps<{ touch?: boolean; tools?: boolean }>()
const emit = defineEmits<{ print: [] }>()
const { project } = useProject()
const { open, printGuide, index, steps, done, toggle, current, setCurrent, step: move, ordinal } = useGuide()
const jumpOpen = ref(false)
const { unit, chosen } = useSettings()
const list = ref<HTMLElement>()
// The current item stays in view whether it changed by a tick, a click or a step change.
watch(() => current.value?.id, () => nextTick(() => list.value?.querySelector('[data-current]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })), { flush: 'post' })

const at = computed(() => Math.min(index.value, steps.value.length - 1))
const step = computed(() => steps.value[at.value]!)
const real = computed(() => steps.value[0]?.id !== 'empty')
const sources = computed(() => usedSources(steps.value))
const lines = computed(() => stepLines(step.value, unit.value, uiLang.value))
const ticked = computed(() => step.value.items.filter(i => done.value.has(i.id)).length)

// A whole-section jump: lands on the step's first unticked item.
function jump(i: number) {
  index.value = i
  setCurrent(currentItem(steps.value[i], done.value)?.id ?? '', true)
  jumpOpen.value = false
}

function download() {
  const url = URL.createObjectURL(new Blob([guideMarkdown(project.value.name, steps.value, done.value, unit.value, uiLang.value)], { type: 'text/markdown' }))
  downloadUrl(url, `${slug(project.value.name)}-${L('rehber', 'guide')}.md`)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function printNow() {
  printGuide.value = true
  emit('print')
}
</script>

<template>
  <section class="flex min-h-0 flex-col" :aria-label="L('Kurulum rehberi', 'Build guide')">
    <div class="flex items-center gap-2 border-b border-border whitespace-nowrap" :class="tools ? 'px-3' : 'p-3'">
      <h2 class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Kurulum rehberi', 'Build guide') }}</h2>
      <template v-if="real">
        <ElfPopover v-model:open="jumpOpen">
          <ElfPopoverTrigger as-child>
            <ElfButton variant="ghost" size="sm" :class="touch ? 'h-11' : 'h-6'" class="ml-auto px-1.5 font-mono text-xs" :title="L('Adıma git', 'Go to step')" :aria-label="L('Adıma git', 'Go to step')">{{ L('Adım', 'Step') }} {{ at + 1 }} / {{ steps.length }}</ElfButton>
          </ElfPopoverTrigger>
          <ElfPopoverContent align="end" class="max-h-80 w-72 overflow-y-auto p-1">
            <button
              v-for="(s, i) in steps"
              :key="s.id"
              type="button"
              class="flex w-full items-center gap-2 px-2 py-1 text-left text-xs hover:bg-muted"
              :class="[i === at && 'bg-primary/10 font-semibold', touch && 'min-h-11']"
              @click="jump(i)"
            >
              <span class="w-5 shrink-0 font-mono text-muted-foreground">{{ i + 1 }}</span>{{ s.title }}
            </button>
          </ElfPopoverContent>
        </ElfPopover>
        <span class="font-mono text-xs text-muted-foreground" aria-live="polite">{{ L('Madde', 'Item') }} {{ ordinal.n }} / {{ ordinal.total }}</span>
      </template>
      <ElfButton v-if="!touch" variant="ghost" size="sm" :class="real ? '' : 'ml-auto'" @click="open = false">{{ L('Kapat', 'Close') }}</ElfButton>
    </div>

    <!-- Asked once: every length in the guide follows this (also under "Ayarlar"). -->
    <div v-if="!touch && real && !chosen" class="flex flex-col gap-2 border-b border-border bg-muted p-3 text-xs">
      <span>{{ L('Uzunluklar hangi birimde gösterilsin?', 'Which unit should lengths use?') }}</span>
      <div class="flex gap-2">
        <ElfButton size="sm" variant="outline" @click="unit = 'metric'">{{ L('Metrik (mm / cm)', 'Metric (mm / cm)') }}</ElfButton>
        <ElfButton size="sm" variant="outline" @click="unit = 'inch'">{{ L('İnç', 'Inch') }}</ElfButton>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto p-3">
      <h3 class="text-sm font-semibold">{{ step.title }}</h3>
      <p v-if="step.intro" class="mt-1 text-xs text-muted-foreground">{{ step.intro }}</p>
      <p v-if="lines.common.length" class="mt-1 text-xs"><span class="font-medium">{{ L('Her kabloda —', 'On every wire —') }}</span> {{ lines.common.join('; ') }}</p>
      <p v-if="real" class="mt-1 text-xs text-muted-foreground">{{ ticked }} / {{ step.items.length }} {{ L('tamam', 'done') }}</p>

      <ul ref="list" class="mt-3 flex flex-col gap-2">
        <li
          v-for="it in step.items"
          :key="it.id"
          class="flex gap-2 border border-l-4 border-border p-2 text-sm"
          :class="current?.id === it.id ? 'border-l-primary bg-primary/10' : 'cursor-pointer'"
          :data-current="current?.id === it.id ? '' : undefined"
          @click="setCurrent(it.id)"
        >
          <!-- The label makes the whole 44px square tick on a phone. -->
          <label class="flex shrink-0 justify-center" :class="touch ? '-m-2 size-11 items-center' : 'mt-0.5 self-start'" @click.stop>
            <ElfCheckbox :model-value="done.has(it.id)" :aria-label="L(`Yaptım: ${it.text}`, `Done: ${it.text}`)" @update:model-value="toggle(it.id, $event === true)" />
          </label>
          <div class="min-w-0 flex-1">
            <div v-if="current?.id === it.id" class="mb-1 flex items-center gap-2">
              <span class="bg-primary px-1.5 py-px text-[10px] font-semibold text-primary-foreground">{{ L('Şimdi', 'Now') }}</span>
              <ElfButton v-if="!touch && hasFocus(it)" variant="outline" size="sm" class="ml-auto h-6 px-2 text-xs" :title="L('Tuvalde bu adımın parçasına ya da kablosuna yakınlaş', 'Zoom the canvas to this item’s part or wire')" @click.stop="setCurrent(it.id, true)">{{ L('Göster', 'Show') }}</ElfButton>
            </div>
            <p :class="done.has(it.id) ? 'text-muted-foreground line-through' : ''">
              <span v-for="z in it.zones" :key="z" class="mr-1 border border-border bg-muted px-1 py-px text-[10px] font-semibold text-foreground">{{ z }}</span>{{ it.text }}
            </p>
            <template v-if="it.wire">
              <p class="mt-1 flex items-center gap-2 text-xs">
                <span v-if="!it.wire.cable" class="inline-block h-2.5 w-5 shrink-0 border-2 border-[var(--color-wire-casing)]" :style="{ background: `var(--color-wire-${it.wire.color}, ${it.wire.color})` }" />
                {{ wireLine(it.wire, uiLang) }}
              </p>
              <p v-for="l in lines.items.get(it.id)" :key="l" class="mt-1 text-xs text-muted-foreground">{{ l }}</p>
            </template>
          </div>
        </li>
      </ul>

      <details v-if="real && at === steps.length - 1" class="mt-4">
        <summary class="cursor-pointer text-xs font-semibold uppercase text-muted-foreground">{{ L('Kaynaklar', 'Sources') }}</summary>
        <ul class="mt-1 flex flex-col gap-1 text-xs">
          <li v-for="s in sources" :key="s.id"><a :href="s.url" target="_blank" rel="noopener noreferrer" class="underline">{{ L(s.title, s.en) }}</a></li>
        </ul>
      </details>
    </div>

    <!-- `tools` is a low, wide screen: one row, or the list has no height left. -->
    <div class="flex gap-2 border-t border-border" :class="tools ? 'flex-wrap items-center p-1.5' : 'flex-col p-3'">
      <div v-if="real" class="flex flex-1 gap-2">
        <ElfButton variant="outline" size="sm" class="flex-1" :class="touch && (tools ? 'h-11' : 'h-12 text-base')" :disabled="ordinal.n <= 1" :title="L('Önceki madde (←)', 'Previous item (←)')" @click="move(-1)">{{ L('Önceki', 'Previous') }}</ElfButton>
        <ElfButton size="sm" class="flex-1" :class="touch && (tools ? 'h-11' : 'h-12 text-base')" :disabled="ordinal.n >= ordinal.total && (!current || done.has(current.id))" :title="L('Sonraki madde (→)', 'Next item (→)')" @click="move(1)">{{ L('Sonraki', 'Next') }}</ElfButton>
      </div>
      <div v-if="(!touch || tools) && real" class="flex flex-wrap items-center gap-2" :class="touch && '[&_button:not([role=switch])]:h-11'">
        <label class="flex items-center gap-2 text-xs text-muted-foreground"><ElfSwitch v-model="printGuide" size="sm" />{{ L('Yazdırmaya ekle', 'Include in print') }}</label>
        <ElfButton variant="outline" size="sm" class="ml-auto" @click="printNow">{{ L('Yazdır', 'Print') }}</ElfButton>
        <ElfButton variant="outline" size="sm" @click="download">{{ L('Rehberi indir (.md)', 'Download guide (.md)') }}</ElfButton>
      </div>
    </div>
  </section>
</template>
