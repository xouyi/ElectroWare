<script setup lang="ts">
import type { Pt } from '../../shared/route'

// The editor on a phone held sideways: a top bar, a rail that opens one panel at a time, and the canvas (the slot).
const emit = defineEmits<{ rename: [e: Event]; focus: [nodeId: string]; splice: [wireId: string, pair: boolean]; print: [] }>()
/** The table laid over the canvas, if any. */
const table = defineModel<'connections' | 'battery' | undefined>('table', { required: true })
defineProps<{ routes: ReadonlyMap<string, Pt[]> }>()
const { project, findings, runValidation } = useProject()
const { open: guideOpen } = useGuide()

const { panel, multiSelect, armed } = useDraw()
type Panel = NonNullable<typeof panel.value>
// Arming a zone or note is for drawing on the canvas: the panel gets out of its way.
watch(armed, (a) => { if (a) panel.value = null })
onMounted(() => { panel.value = null })
onUnmounted(() => { multiSelect.value = false })
// A field under the on-screen keyboard is brought back into view once the panel has shrunk.
function reveal(e: FocusEvent) {
  const el = e.target as HTMLElement
  if (el.matches('input, textarea')) setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 300)
}
// Hides the browser's address bar where the browser allows it (not iPhone Safari; an installed app has no bar).
const { touch } = useDevice()
const canFullscreen = document.fullscreenEnabled && !window.matchMedia('(display-mode: standalone)').matches
const fullscreen = ref(!!document.fullscreenElement)
const syncFullscreen = () => { fullscreen.value = !!document.fullscreenElement }
onMounted(() => document.addEventListener('fullscreenchange', syncFullscreen))
onUnmounted(() => document.removeEventListener('fullscreenchange', syncFullscreen))
function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else document.documentElement.requestFullscreen().catch(() => {})
}
// A browser only goes full screen from a touch, so the first one does it. Once: leaving full screen is respected.
function autoFullscreen() {
  if (canFullscreen && touch.value && !document.fullscreenElement) toggleFullscreen()
}
const errors = computed(() => findings.value?.filter(f => f.severity === 'error').length ?? 0)
const RAIL = computed<{ id: Panel; label: string; title: string; icon: string }[]>(() => [
  { id: 'parts', label: L('Parça', 'Parts'), title: L('Parçalar', 'Parts'), icon: 'M12 5v14M5 12h14' },
  { id: 'selection', label: L('Seçili', 'Select'), title: L('Seçili öğe', 'Selection'), icon: 'M5 3l14 7-6 2-2 6z' },
  { id: 'findings', label: L('Bulgu', 'Issues'), title: L('Bulgular', 'Findings'), icon: 'M12 4 2 20h20zM12 10v4M12 17v.5' },
])
const title = computed(() => RAIL.value.find(r => r.id === panel.value)?.title)
const full = computed(() => guideOpen.value || !!table.value)

function check() {
  runValidation()
  panel.value = 'findings'
}
function focus(id: string) {
  panel.value = null
  table.value = undefined
  emit('focus', id)
}
function splice(id: string, pair: boolean) {
  panel.value = null
  emit('splice', id, pair)
}
function back() {
  guideOpen.value = false
  table.value = undefined
}
// Focus on the panel itself: focusing its first field would raise the on-screen keyboard.
function focusPanel(e: Event) {
  e.preventDefault()
  ;(e.target as HTMLElement).focus()
}
</script>

<template>
  <div class="safe-area flex h-dvh flex-col overflow-hidden" @pointerup.capture.once="autoFullscreen">
    <header class="flex h-11 shrink-0 items-center gap-1 border-b border-border pl-2.5">
      <BrandMark />
      <ElfInput
        :model-value="project.name"
        class="h-11 min-w-0 flex-1 truncate"
        maxlength="60"
        :aria-label="L('Proje adı', 'Project name')"
        @change="emit('rename', $event)"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <UndoRedo class="[&_button]:size-11" />
      <ElfButton class="h-11" @click="check">{{ L('Doğrula', 'Check') }}</ElfButton>
      <ElfButton
        v-if="canFullscreen"
        variant="ghost"
        size="icon"
        class="size-11"
        :title="fullscreen ? L('Tam ekrandan çık', 'Exit full screen') : L('Tam ekran', 'Full screen')"
        :aria-label="fullscreen ? L('Tam ekrandan çık', 'Exit full screen') : L('Tam ekran', 'Full screen')"
        :aria-pressed="fullscreen"
        @click="toggleFullscreen"
      >
        <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="fullscreen ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'" /></svg>
      </ElfButton>
      <slot name="actions" />
    </header>
    <div class="relative flex min-h-0 flex-1">
      <nav class="flex w-11 shrink-0 flex-col border-r border-border" :aria-label="L('Paneller', 'Panels')">
        <button
          v-for="r in RAIL"
          :key="r.id"
          type="button"
          class="relative flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] hover:bg-accent"
          :class="panel === r.id && 'bg-accent'"
          :aria-label="r.title"
          aria-haspopup="dialog"
          :aria-expanded="panel === r.id"
          @click="panel = r.id"
        >
          <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="r.icon" /></svg>
          {{ r.label }}
          <span v-if="r.id === 'findings' && errors" class="absolute right-0.5 top-0.5 bg-destructive px-1 font-mono text-[10px] leading-4 text-destructive-foreground">{{ errors }}</span>
        </button>
        <button
          type="button"
          class="flex h-14 flex-col items-center justify-center gap-0.5 text-[10px]"
          :class="multiSelect ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'"
          :aria-label="L('Çoklu seçim', 'Multi-select')"
          :aria-pressed="multiSelect"
          @click="multiSelect = !multiSelect"
        >
          <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h10v10H4zM18 9h2v11H9v-2M6.5 9l2 2 3-4" /></svg>
          {{ L('Çoklu', 'Multi') }}
        </button>
      </nav>
      <main class="relative min-h-0 min-w-0 flex-1" :aria-label="L('Tuval', 'Canvas')">
        <slot />
      </main>
      <!-- Over the rail and the canvas, which stays mounted beneath. -->
      <div v-if="full" class="absolute inset-0 z-30 flex bg-background">
        <button type="button" class="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-border pt-3 text-[10px] hover:bg-accent" :aria-label="L('Tuvale dön', 'Back to the canvas')" @click="back">
          <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
          {{ L('Geri', 'Back') }}
        </button>
        <GuidePanel v-if="guideOpen" touch tools class="min-w-0 flex-1" @print="emit('print')" />
        <PowerPanel v-else-if="table === 'battery'" :routes="routes" class="min-w-0 flex-1" @focus="focus" />
        <RegistryPanel v-else class="min-w-0 flex-1" @focus="focus" />
      </div>
    </div>

    <ElfSheet :open="!!panel" @update:open="v => v || (panel = null)">
      <ElfSheetContent
        side="left"
        :show-close-button="false"
        :aria-describedby="undefined"
        class="sim-panel safe-area h-dvh w-[min(20rem,60vw)] gap-0 overflow-hidden p-0 sm:max-w-none sm:p-0"
        @open-auto-focus="focusPanel"
        @focusin="reveal"
      >
        <div class="flex shrink-0 items-center justify-between border-b border-border pl-3">
          <ElfSheetTitle class="text-xs font-semibold uppercase text-muted-foreground">{{ title }}</ElfSheetTitle>
          <ElfSheetClose as-child>
            <ElfButton variant="ghost" size="icon" class="size-11" :aria-label="L('Kapat', 'Close')">✕</ElfButton>
          </ElfSheetClose>
        </div>
        <!-- The palette scrolls inside itself; its own heading repeats the one above. -->
        <PartPalette v-if="panel === 'parts'" @picked="panel = null" class="min-h-0 flex-1 p-3 [&>h2]:hidden" />
        <div v-else class="min-h-0 flex-1 overflow-y-auto p-3">
          <InspectorPanel v-if="panel === 'selection'" @splice="splice" />
          <FindingsPanel v-else-if="panel === 'findings'" @focus="focus" />
        </div>
      </ElfSheetContent>
    </ElfSheet>
  </div>
</template>
