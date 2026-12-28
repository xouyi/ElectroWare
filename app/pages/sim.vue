<script setup lang="ts">
useHead({ title: () => L('Devre Tasarımı', 'Circuit design') })

import { toast } from '@xouyi/elfui'
import { diagramImage, downloadUrl, exportDiagram, slug } from '../utils/exportDiagram'
import { swerveRobot } from '../../shared/engine/fixtures'
import { competitionRobot, virtualRobot } from '../../shared/engine/guideSchematics'
import { systemcoreRobot } from '../../shared/engine/systemcoreFixtures'
import { bomCsv } from '../../shared/bom'
import { emptyProject } from '../../shared/project'
import type { Pt } from '../../shared/route'
import type { Project } from '../../shared/project'
import { sheetProjects } from '../../shared/sheets'
import type { Sheet } from '../../shared/sheets'
import { wireLabels } from '../../shared/labels'
import type { WireLabel } from '../../shared/labels'
import type { Actions } from '../components/SimActions.vue'

const { project, runValidation, renameProject, newProject, importJson, exportJson, openRecent, keepCurrent } = useProject()
const canvas = ref<{ focusNode: (id: string) => void; fitView: () => void; spliceMid: (id: string, pair?: boolean) => void; routes: Map<string, Pt[]> }>()
const fileInput = ref<HTMLInputElement>()
const confirmNew = ref(false)
const printImage = ref('')
// The print sheet (parts list, channel table, guide) is built only while printing: kept mounted it recomputed the parts
// list and power channels on every edit. Ctrl+P works too: Vue renders it in the beforeprint handler's microtasks.
const printing = ref(false)
onMounted(() => {
  window.addEventListener('beforeprint', () => { printing.value = true })
  window.addEventListener('afterprint', () => { printing.value = false; sheets.value = undefined; labels.value = undefined })
})
// The subsystem sheets while they are printed (they replace the print sheet), and the page being drawn offscreen.
const sheets = shallowRef<{ source: Project; pages: Sheet[]; images: string[] }>()
// The wire labels while they are printed.
const labels = shallowRef<WireLabel[]>()
const preparing = ref(false)
// The table laid over the canvas.
const table = ref<'connections' | 'battery'>()
const toggleTable = (name: 'connections' | 'battery') => { table.value = table.value === name ? undefined : name }
const drawing = shallowRef<{ sheet: Sheet; key: number; done: (image: string) => void; fail: (e: unknown) => void }>()
const { open: guideOpen } = useGuide()
const { unit } = useSettings()
// A phone held upright gets the guide only; held sideways, the compact editor.
const { compact, landscape } = useDevice()
// The phone layouts reach under the notch and pad themselves with the safe-area insets.
useHead({ meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' }] })
useOffline()
const { incoming, manualLink, answer, dismiss, copyLink, kept } = useShare(() => canvas.value?.fitView())

const onRename = (e: Event) => {
  const el = e.target as HTMLInputElement
  renameProject(el.value)
  el.value = project.value.name
}

const run = async (job: () => Promise<void>) => {
  try { await job() } catch (e) { toast((e as Error).message || L('Dışa aktarma başarısız.', 'Export failed.'), { variant: 'destructive' }) }
}

function save(text: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  downloadUrl(url, name)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const saveProject = () => save(exportJson(), 'application/json', `${slug(project.value.name)}.json`)
const routes = () => canvas.value?.routes ?? new Map<string, Pt[]>()
// The cut list sits beside the canvas, not inside it.
provide('canvas-routes', routes)
const saveBom = () => save(bomCsv(project.value, routes(), unit.value, uiLang.value), 'text/csv;charset=utf-8', L(`${slug(project.value.name)}-malzeme-listesi.csv`, `${slug(project.value.name)}-parts-list.csv`))

const print = () => run(async () => {
  // An empty canvas still prints its (empty) sheet, just without a diagram.
  printImage.value = project.value.nodes.length ? await diagramImage('png', true) : ''
  printing.value = true
  await nextTick()
  await document.querySelector<HTMLImageElement>('#print-sheet img')?.decode()
  window.print()
})

const printLabels = () => run(async () => {
  labels.value = wireLabels(project.value, uiLang.value)
  await nextTick()
  window.print()
})

// Works on a snapshot and an offscreen canvas: the open project, its history and the recent list are never written.
const printSheets = () => run(async () => {
  if (preparing.value) return
  preparing.value = true
  try {
    const source = project.value
    const pages = sheetProjects(source, uiLang.value)
    const images: string[] = []
    for (const [key, sheet] of pages.entries()) {
      if (sheet.kind === 'overview') images.push(source.nodes.length ? await diagramImage('png', true) : '')
      else if (!sheet.project?.nodes.length) images.push('')
      else images.push(await new Promise<string>((done, fail) => { drawing.value = { sheet, key, done, fail } }))
    }
    drawing.value = undefined
    sheets.value = { source, pages, images }
    await nextTick()
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('#sheet-pages img')].map(i => i.decode()))
    window.print()
  }
  finally {
    drawing.value = undefined
    preparing.value = false
  }
})

async function onFile(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (!file) return
  const text = await file.text()
  // An opened project shows whole, like a new example.
  await show(() => importJson(text))
}

const blank = () => emptyProject(uiLang.value)
const swerve = () => swerveRobot(uiLang.value)
const competition = () => competitionRobot(uiLang.value)
const systemcore = () => systemcoreRobot(uiLang.value)
const virtual = () => virtualRobot(uiLang.value)
// Puts another project on the canvas and shows it whole. It asks only when the open one could not be kept.
let pending = () => {}
async function show(load: () => void) {
  load()
  await nextTick()
  canvas.value?.fitView()
}
function ask(load: () => void) {
  if (keepCurrent()) return show(load)
  pending = load
  confirmNew.value = true
}
const askNew = (start: () => Project) => ask(() => newProject(start))

const EXAMPLES = { swerve, competition, systemcore, virtual }
const actions: Actions = {
  newProject: () => askNew(blank),
  openFile: () => fileInput.value?.click(),
  saveProject,
  share: copyLink,
  openRecent: id => ask(() => openRecent(id)),
  example: name => askNew(EXAMPLES[name]),
  image: (format, light) => run(() => exportDiagram(format, project.value.name, light)),
  print,
  printSheets,
  printLabels,
  saveBom,
  // A phone shows one of the two, full screen.
  guide: () => { table.value = undefined; guideOpen.value = true },
  connections: () => { guideOpen.value = false; table.value = 'connections' },
  battery: () => { guideOpen.value = false; table.value = 'battery' },
}
</script>

<template>
  <MobileGuide v-if="compact && !landscape" class="print:hidden" />

  <CompactShell v-else-if="compact" v-model:table="table" :routes="routes()" class="print:hidden" @rename="onRename" @focus="canvas?.focusNode($event)" @splice="(id, pair) => canvas?.spliceMid(id, pair)" @print="print">
    <template #actions><SimActions :actions="actions" compact /></template>
    <SimCanvas ref="canvas" slim />
  </CompactShell>

  <div v-else class="safe-area flex h-dvh flex-col print:hidden">
    <header class="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 xl:gap-3 xl:px-4">
      <span class="flex items-center gap-2">
        <BrandMark />
        <span class="flex flex-col leading-none">
          <span class="font-semibold text-primary">ElectroWare</span>
          <span class="mt-0.5 text-[10px] text-muted-foreground">made by xouyi</span>
        </span>
      </span>
      <ElfInput
        :model-value="project.name"
        class="h-8 w-44 min-w-20 shrink xl:w-56"
        maxlength="60"
        :aria-label="L('Proje adı', 'Project name')"
        @change="onRename"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <UndoRedo class="shrink-0" />
      <div class="flex shrink-0 items-center gap-1 xl:gap-2">
        <ElfButton size="sm" @click="runValidation">{{ L('Doğrula', 'Check') }}</ElfButton>
        <ElfButton :variant="guideOpen ? 'default' : 'outline'" size="sm" :aria-pressed="guideOpen" @click="guideOpen = !guideOpen">{{ L('Rehber', 'Guide') }}</ElfButton>
        <ElfButton :variant="table === 'connections' ? 'default' : 'outline'" size="sm" :aria-pressed="table === 'connections'" @click="toggleTable('connections')">{{ L('Bağlantılar', 'Connections') }}</ElfButton>
        <ElfButton :variant="table === 'battery' ? 'default' : 'outline'" size="sm" :aria-pressed="table === 'battery'" @click="toggleTable('battery')">{{ L('Akü', 'Battery') }}</ElfButton>
      </div>
      <div class="ml-auto flex shrink-0 items-center gap-1 xl:gap-2">
        <SimActions :actions="actions" />
      </div>
    </header>
    <div class="grid min-h-0 flex-1" :class="guideOpen ? 'grid-cols-[16rem_1fr_26rem]' : 'grid-cols-[16rem_1fr_20rem]'">
      <aside class="flex min-h-0 flex-col border-r border-border p-3">
        <PartPalette class="min-h-0 flex-1" />
      </aside>
      <main class="relative min-h-0" :aria-label="L('Tuval', 'Canvas')">
        <SimCanvas ref="canvas" />
        <!-- Laid over the canvas, which stays mounted beneath it. -->
        <RegistryPanel v-if="table === 'connections'" class="absolute inset-0 z-20" @focus="table = undefined; canvas?.focusNode($event)" />
        <PowerPanel v-else-if="table === 'battery'" :routes="routes()" class="absolute inset-0 z-20" @focus="table = undefined; canvas?.focusNode($event)" />
      </main>
      <aside v-if="guideOpen" class="flex min-h-0 flex-col border-l border-border">
        <GuidePanel class="min-h-0 flex-1" @print="print" />
      </aside>
      <!-- The inspector takes the column; findings stay a short bar until there is something to list. -->
      <aside v-else class="flex min-h-0 flex-col border-l border-border">
        <section class="min-h-0 flex-1 overflow-y-auto p-3">
          <h2 class="mb-2 text-xs font-semibold uppercase text-muted-foreground">{{ L('Seçili öğe', 'Selection') }}</h2>
          <InspectorPanel @splice="(id, pair) => canvas?.spliceMid(id, pair)" />
        </section>
        <section class="max-h-[45%] min-h-0 shrink-0 overflow-y-auto border-t border-border p-3">
          <h2 class="mb-2 text-xs font-semibold uppercase text-muted-foreground">{{ L('Bulgular', 'Findings') }}</h2>
          <FindingsPanel @focus="canvas?.focusNode($event)" />
        </section>
      </aside>
    </div>
  </div>

  <input ref="fileInput" type="file" accept="application/json,.json" class="hidden" :aria-label="L('Proje dosyası seç', 'Choose a project file')" @change="onFile">

  <SheetPages v-if="sheets" v-bind="sheets" :routes="routes()" />
  <LabelPages v-else-if="labels" :labels="labels" :name="project.name" />
  <PrintSheet v-else-if="printing" :image="printImage" :routes="routes()" />

  <SheetCanvas v-if="drawing" :key="drawing.key" :sheet="drawing.sheet" @done="drawing.done" @fail="drawing.fail" />
  <div v-if="preparing" role="status" class="fixed inset-0 z-50 flex items-center justify-center bg-background/80 text-sm print:hidden">
    <p class="border border-border bg-card px-4 py-3">{{ L('Sayfalar hazırlanıyor…', 'Preparing sheets…') }}</p>
  </div>

  <ElfAlertDialog v-model:open="confirmNew">
    <ElfAlertDialogContent>
      <ElfAlertDialogHeader>
        <ElfAlertDialogTitle>{{ L('Bu proje saklanamadı, devam edilsin mi?', 'This project could not be kept. Continue?') }}</ElfAlertDialogTitle>
        <ElfAlertDialogDescription>
          {{ L('Tarayıcı bu projeyi "Son projeler"e kaydedemedi (depolama dolu ya da kapalı). Devam edersen tuvalden kalkar; sayfa açıkken "Geri Al" ile dönersin.', 'The browser could not keep this project under “Recent projects” (storage full or blocked). Continuing removes it from the canvas; “Undo” brings it back while the page is open.') }}
        </ElfAlertDialogDescription>
      </ElfAlertDialogHeader>
      <ElfAlertDialogFooter>
        <ElfAlertDialogCancel>{{ L('Vazgeç', 'Cancel') }}</ElfAlertDialogCancel>
        <ElfAlertDialogAction @click="show(pending)">{{ L('Devam et', 'Continue') }}</ElfAlertDialogAction>
      </ElfAlertDialogFooter>
    </ElfAlertDialogContent>
  </ElfAlertDialog>

  <ElfAlertDialog :open="!!incoming" @update:open="v => v || dismiss()">
    <ElfAlertDialogContent>
      <ElfAlertDialogHeader>
        <ElfAlertDialogTitle>{{ L('Bağlantıdaki proje açılsın mı?', 'Open the project from the link?') }}</ElfAlertDialogTitle>
        <ElfAlertDialogDescription>
          {{ kept ? L(`“${incoming?.name}” açılır; “${project.name}” projen "Dosya → Son projeler" altında durur.`, `“${incoming?.name}” opens; your project “${project.name}” stays under “File → Recent projects”.`) : L(`“${incoming?.name}” açılırsa bu tarayıcıdaki “${project.name}” projesinin yerini alır.`, `Opening “${incoming?.name}” replaces the project “${project.name}” saved in this browser.`) }}
        </ElfAlertDialogDescription>
      </ElfAlertDialogHeader>
      <ElfAlertDialogFooter>
        <ElfAlertDialogCancel>{{ L('Kendi projemde kal', 'Keep my project') }}</ElfAlertDialogCancel>
        <ElfAlertDialogAction @click="answer(true)">{{ L('Bağlantıdaki projeyi aç', 'Open the linked project') }}</ElfAlertDialogAction>
      </ElfAlertDialogFooter>
    </ElfAlertDialogContent>
  </ElfAlertDialog>

  <ElfAlertDialog :open="!!manualLink" @update:open="v => v || (manualLink = '')">
    <ElfAlertDialogContent>
      <ElfAlertDialogHeader>
        <ElfAlertDialogTitle>{{ L('Bağlantıyı kopyala', 'Copy the link') }}</ElfAlertDialogTitle>
        <ElfAlertDialogDescription>{{ L(`Tarayıcı panoya yazmaya izin vermedi (${manualLink.length} karakter). Aşağıdan seçip kopyala.`, `The browser did not allow writing to the clipboard (${manualLink.length} characters). Select it below and copy.`) }}</ElfAlertDialogDescription>
      </ElfAlertDialogHeader>
      <ElfInput :model-value="manualLink" readonly :aria-label="L('Paylaşım bağlantısı', 'Share link')" @focus="($event.target as HTMLInputElement).select()" />
      <ElfAlertDialogFooter>
        <ElfAlertDialogCancel>{{ L('Kapat', 'Close') }}</ElfAlertDialogCancel>
      </ElfAlertDialogFooter>
    </ElfAlertDialogContent>
  </ElfAlertDialog>
</template>
