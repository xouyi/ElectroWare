<script setup lang="ts">
useHead({ title: () => L('Devre Tasarımı', 'Circuit design') })

import { toast } from '@xouyi/elfui'
import { diagramImage, downloadUrl, exportDiagram, slug } from '../utils/exportDiagram'
import { swerveRobot } from '../../shared/engine/fixtures'
import { competitionRobot, virtualRobot } from '../../shared/engine/guideSchematics'
import { systemcoreRobot } from '../../shared/engine/systemcoreFixtures'
import { bomCsv } from '../../shared/bom'
import { emptyProject } from '../../shared/project'
import { ago } from '../../shared/recent'
import type { Pt } from '../../shared/route'
import type { Project } from '../../shared/project'
import { sheetProjects } from '../../shared/sheets'
import type { Sheet } from '../../shared/sheets'
import { wireLabels } from '../../shared/labels'
import type { WireLabel } from '../../shared/labels'

const { project, canUndo, canRedo, undo, redo, runValidation, renameProject, newProject, importJson, exportJson, recents, openRecent, removeRecent, keepCurrent } = useProject()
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
const registryOpen = ref(false)
const drawing = shallowRef<{ sheet: Sheet; key: number; done: (image: string) => void; fail: (e: unknown) => void }>()
const { open: guideOpen } = useGuide()
const { unit } = useSettings()
// Below lg only the guide is offered. Printing narrows the page: that must not swap the views mid-print.
const lg = window.matchMedia('(min-width: 64rem)')
const wide = ref(lg.matches)
const onWidth = () => { if (!window.matchMedia('print').matches) wide.value = lg.matches }
onMounted(() => lg.addEventListener('change', onWidth))
onUnmounted(() => lg.removeEventListener('change', onWidth))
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
</script>

<template>
  <MobileGuide v-if="!wide" class="print:hidden" />

  <div v-else class="flex h-dvh flex-col print:hidden">
    <header class="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4">
      <span class="flex items-center gap-2">
        <BrandMark />
        <span class="flex flex-col leading-none">
          <span class="font-semibold text-primary">ElectroWare</span>
          <span class="mt-0.5 text-[10px] text-muted-foreground">made by xouyi</span>
        </span>
      </span>
      <ElfInput
        :model-value="project.name"
        class="h-8 w-44 xl:w-56"
        maxlength="60"
        :aria-label="L('Proje adı', 'Project name')"
        @change="onRename"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <div class="flex items-center gap-1">
        <ElfButton variant="ghost" size="icon" :disabled="!canUndo" :title="L('Geri Al (Ctrl+Z)', 'Undo (Ctrl+Z)')" :aria-label="L('Geri Al (Ctrl+Z)', 'Undo (Ctrl+Z)')" @click="undo">
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
        </ElfButton>
        <ElfButton variant="ghost" size="icon" :disabled="!canRedo" :title="L('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)')" :aria-label="L('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)')" @click="redo">
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
        </ElfButton>
      </div>
      <div class="flex items-center gap-2">
        <ElfButton size="sm" @click="runValidation">{{ L('Doğrula', 'Check') }}</ElfButton>
        <ElfButton :variant="guideOpen ? 'default' : 'outline'" size="sm" :aria-pressed="guideOpen" @click="guideOpen = !guideOpen">{{ L('Rehber', 'Guide') }}</ElfButton>
        <ElfButton :variant="registryOpen ? 'default' : 'outline'" size="sm" :aria-pressed="registryOpen" @click="registryOpen = !registryOpen">{{ L('Bağlantılar', 'Connections') }}</ElfButton>
      </div>
      <div class="ml-auto flex items-center gap-2">
        <ElfDropdownMenu>
          <ElfDropdownMenuTrigger as-child>
            <ElfButton variant="outline" size="sm">{{ L('Dosya', 'File') }}</ElfButton>
          </ElfDropdownMenuTrigger>
          <ElfDropdownMenuContent align="end" class="max-h-[80dvh] w-64">
            <ElfDropdownMenuItem @select="askNew(blank)">{{ L('Yeni proje', 'New project') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="fileInput?.click()">{{ L('Aç…', 'Open…') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="saveProject">{{ L('Kaydet: Proje (JSON)', 'Save: Project (JSON)') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="copyLink">{{ L('Paylaş (bağlantıyı kopyala)', 'Share (copy link)') }}</ElfDropdownMenuItem>
            <template v-if="recents.length">
              <ElfDropdownMenuSeparator />
              <ElfDropdownMenuLabel>{{ L('Son projeler', 'Recent projects') }}</ElfDropdownMenuLabel>
              <div v-for="r in recents" :key="r.id" class="flex items-stretch">
                <ElfDropdownMenuItem class="min-w-0 flex-1 flex-col items-start gap-0" :title="r.name" @select="ask(() => openRecent(r.id))">
                  <span class="w-full truncate">{{ r.name }}</span>
                  <span class="text-xs text-muted-foreground">{{ L(`${r.project.nodes.length} parça`, `${r.project.nodes.length} ${r.project.nodes.length === 1 ? 'part' : 'parts'}`) }} · {{ ago(r.savedAt, Date.now(), uiLang) }}</span>
                </ElfDropdownMenuItem>
                <ElfDropdownMenuItem class="shrink-0 justify-center text-muted-foreground" :title="L('Listeden sil', 'Remove from the list')" :aria-label="L(`Listeden sil: ${r.name}`, `Remove from the list: ${r.name}`)" @select.prevent="removeRecent(r.id)">
                  <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </ElfDropdownMenuItem>
              </div>
            </template>
          </ElfDropdownMenuContent>
        </ElfDropdownMenu>
        <ElfDropdownMenu>
          <ElfDropdownMenuTrigger as-child>
            <ElfButton variant="outline" size="sm">{{ L('Örnekler', 'Examples') }}</ElfButton>
          </ElfDropdownMenuTrigger>
          <ElfDropdownMenuContent align="end" class="w-64">
            <ElfDropdownMenuItem @select="askNew(swerve)">{{ L('Swerve şasi', 'Swerve chassis') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="askNew(competition)">{{ L('Systemcore yarışma robotu', 'Systemcore competition robot') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="askNew(systemcore)">{{ L('Systemcore robotu (2027)', 'Systemcore robot (2027)') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="askNew(virtual)">{{ L('Sanal kablolu robot', 'Virtual-wire robot') }}</ElfDropdownMenuItem>
          </ElfDropdownMenuContent>
        </ElfDropdownMenu>
        <ElfDropdownMenu>
          <ElfDropdownMenuTrigger as-child>
            <ElfButton variant="outline" size="sm">{{ L('Dışa aktar', 'Export') }}</ElfButton>
          </ElfDropdownMenuTrigger>
          <ElfDropdownMenuContent align="end" class="w-64">
            <ElfDropdownMenuLabel>{{ L('Resim', 'Picture') }}</ElfDropdownMenuLabel>
            <ElfDropdownMenuItem @select="run(() => exportDiagram('png', project.name))">PNG</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="run(() => exportDiagram('svg', project.name))">SVG</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="run(() => exportDiagram('png', project.name, true))">{{ L('PNG (açık zemin)', 'PNG (light background)') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="run(() => exportDiagram('svg', project.name, true))">{{ L('SVG (açık zemin)', 'SVG (light background)') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuSeparator />
            <ElfDropdownMenuLabel>{{ L('Yazdır / PDF', 'Print / PDF') }}</ElfDropdownMenuLabel>
            <ElfDropdownMenuItem @select="print">{{ L('Şema ve rehber', 'Diagram and guide') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="printSheets">{{ L('Alt sistem sayfaları', 'Subsystem sheets') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuItem :disabled="!project.wires.length" @select="printLabels">{{ L('Kablo etiketleri', 'Wire labels') }}</ElfDropdownMenuItem>
            <ElfDropdownMenuSeparator />
            <ElfDropdownMenuItem @select="saveBom">{{ L('Malzeme listesi (CSV)', 'Parts list (CSV)') }}</ElfDropdownMenuItem>
          </ElfDropdownMenuContent>
        </ElfDropdownMenu>
        <SettingsDialog />
        <ThemeToggle />
        <input ref="fileInput" type="file" accept="application/json,.json" class="hidden" :aria-label="L('Proje dosyası seç', 'Choose a project file')" @change="onFile">
      </div>
    </header>
    <div class="grid min-h-0 flex-1" :class="guideOpen ? 'grid-cols-[16rem_1fr_26rem]' : 'grid-cols-[16rem_1fr_20rem]'">
      <aside class="flex min-h-0 flex-col border-r border-border p-3">
        <PartPalette class="min-h-0 flex-1" />
      </aside>
      <main class="relative min-h-0" :aria-label="L('Tuval', 'Canvas')">
        <SimCanvas ref="canvas" />
        <!-- Laid over the canvas, which stays mounted beneath it. -->
        <RegistryPanel v-if="registryOpen" class="absolute inset-0 z-20" @focus="registryOpen = false; canvas?.focusNode($event)" />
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
