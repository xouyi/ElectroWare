<script setup lang="ts">
useHead({ title: 'Devre Tasarımı' })

import { toast } from '@xouyi/elfui'
import { diagramImage, downloadUrl, exportDiagram, slug } from '../utils/exportDiagram'
import { subsystemRobot, swerveRobot } from '../../shared/engine/fixtures'
import { bomCsv } from '../../shared/bom'
import { emptyProject } from '../../shared/project'
import type { Pt } from '../../shared/route'
import type { Project } from '../../shared/project'

const { project, paired, canUndo, canRedo, undo, redo, runValidation, renameProject, newProject, importJson, exportJson } = useProject()
const canvas = ref<{ focusNode: (id: string) => void; fitView: () => void; spliceMid: (id: string, pair?: boolean) => void; routes: Map<string, Pt[]> }>()
const fileInput = ref<HTMLInputElement>()
const confirmNew = ref(false)
const printImage = ref('')
// The print sheet (parts list, channel table, guide) is built only while printing: kept mounted it recomputed the parts
// list and power channels on every edit. Ctrl+P works too: Vue renders it in the beforeprint handler's microtasks.
const printing = ref(false)
onMounted(() => {
  window.addEventListener('beforeprint', () => { printing.value = true })
  window.addEventListener('afterprint', () => { printing.value = false })
})
const { open: guideOpen } = useGuide()
const { armed, armZone, armNote } = useDraw()
const { unit } = useSettings()
// Below lg only the guide is offered. Printing narrows the page: that must not swap the views mid-print.
const lg = window.matchMedia('(min-width: 64rem)')
const wide = ref(lg.matches)
const onWidth = () => { if (!window.matchMedia('print').matches) wide.value = lg.matches }
onMounted(() => lg.addEventListener('change', onWidth))
onUnmounted(() => lg.removeEventListener('change', onWidth))
const { incoming, manualLink, answer, dismiss, copyLink } = useShare(() => canvas.value?.fitView())

const onRename = (e: Event) => {
  const el = e.target as HTMLInputElement
  renameProject(el.value)
  el.value = project.value.name
}

const run = async (job: () => Promise<void>) => {
  try { await job() } catch (e) { toast((e as Error).message || 'Dışa aktarma başarısız.', { variant: 'destructive' }) }
}

function save(text: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  downloadUrl(url, name)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const saveProject = () => save(exportJson(), 'application/json', `${slug(project.value.name)}.json`)
const routes = () => canvas.value?.routes ?? new Map<string, Pt[]>()
const saveBom = () => save(bomCsv(project.value, routes(), unit.value), 'text/csv;charset=utf-8', `${slug(project.value.name)}-malzeme-listesi.csv`)

const print = () => run(async () => {
  // An empty canvas still prints its (empty) sheet, just without a diagram.
  printImage.value = project.value.nodes.length ? await diagramImage('png', true) : ''
  printing.value = true
  await nextTick()
  await document.querySelector<HTMLImageElement>('#print-sheet img')?.decode()
  window.print()
})

async function onFile(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (!file) return
  importJson(await file.text())
  // An opened project shows whole, like a new example.
  await nextTick()
  canvas.value?.fitView()
}

let start: () => Project = emptyProject
async function openNew() {
  newProject(start)
  await nextTick()
  canvas.value?.fitView()
}
function askNew(next: () => Project) {
  start = next
  if (project.value.nodes.length) confirmNew.value = true
  else openNew()
}
</script>

<template>
  <MobileGuide v-if="!wide" class="print:hidden" />

  <div v-else class="flex h-dvh flex-col print:hidden">
    <header class="flex h-12 shrink-0 items-center gap-4 border-b border-border px-4">
      <span class="flex flex-col leading-none">
        <span class="font-semibold text-primary">ElectroWare</span>
        <span class="mt-0.5 text-[10px] text-muted-foreground">made by xouyi</span>
      </span>
      <ElfInput
        :model-value="project.name"
        class="h-8 w-56"
        maxlength="60"
        aria-label="Proje adı"
        @change="onRename"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <div class="ml-auto flex items-center gap-2">
        <ElfButton variant="ghost" size="sm" :disabled="!canUndo" title="Geri Al (Ctrl+Z)" @click="undo">Geri Al</ElfButton>
        <ElfButton variant="ghost" size="sm" :disabled="!canRedo" title="Yinele (Ctrl+Y)" @click="redo">Yinele</ElfButton>
        <label class="ml-2 flex items-center gap-2 text-sm text-muted-foreground">
          <ElfSwitch v-model="paired" size="sm" />
          Çift kablo
        </label>
        <ElfDropdownMenu>
          <ElfDropdownMenuTrigger as-child>
            <ElfButton :variant="armed ? 'default' : 'outline'" size="sm" title="Alt sistem alanı ya da not çiz">Alan / Not</ElfButton>
          </ElfDropdownMenuTrigger>
          <ElfDropdownMenuContent align="end" class="w-48">
            <ElfDropdownMenuLabel>Alan çiz</ElfDropdownMenuLabel>
            <ElfDropdownMenuItem v-for="z in ZONE_PRESETS" :key="z.name" @select="armZone(z.name, z.color)">
              <span class="mr-2 inline-block size-2.5" :style="{ background: `var(--color-zone-${z.color})` }" />{{ z.name }}
            </ElfDropdownMenuItem>
            <ElfDropdownMenuSeparator />
            <ElfDropdownMenuItem @select="armNote()">Not ekle</ElfDropdownMenuItem>
          </ElfDropdownMenuContent>
        </ElfDropdownMenu>
        <ElfButton :variant="guideOpen ? 'default' : 'outline'" size="sm" @click="guideOpen = !guideOpen">Rehber</ElfButton>
        <ElfButton size="sm" @click="runValidation">Doğrula</ElfButton>
        <ElfDropdownMenu>
          <ElfDropdownMenuTrigger as-child>
            <ElfButton variant="outline" size="sm">Yeni</ElfButton>
          </ElfDropdownMenuTrigger>
          <ElfDropdownMenuContent align="end" class="w-48">
            <ElfDropdownMenuItem @select="askNew(emptyProject)">Boş proje</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="askNew(swerveRobot)">Örnek: Swerve şasi</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="askNew(subsystemRobot)">Örnek: Shooter ve intake</ElfDropdownMenuItem>
          </ElfDropdownMenuContent>
        </ElfDropdownMenu>
        <ElfButton variant="outline" size="sm" @click="fileInput?.click()">Aç</ElfButton>
        <ElfButton variant="outline" size="sm" title="Projeyi içeren bağlantıyı kopyala" @click="copyLink">Paylaş</ElfButton>
        <ElfDropdownMenu>
          <ElfDropdownMenuTrigger as-child>
            <ElfButton variant="outline" size="sm">Ayarlar</ElfButton>
          </ElfDropdownMenuTrigger>
          <ElfDropdownMenuContent align="end" class="w-52">
            <ElfDropdownMenuLabel>Ölçü birimi</ElfDropdownMenuLabel>
            <ElfDropdownMenuRadioGroup v-model="unit">
              <ElfDropdownMenuRadioItem value="metric">Metrik (mm / cm)</ElfDropdownMenuRadioItem>
              <ElfDropdownMenuRadioItem value="inch">İnç</ElfDropdownMenuRadioItem>
            </ElfDropdownMenuRadioGroup>
          </ElfDropdownMenuContent>
        </ElfDropdownMenu>
        <ThemeToggle />
        <ElfDropdownMenu>
          <ElfDropdownMenuTrigger as-child>
            <ElfButton variant="outline" size="sm">Dışa Aktar</ElfButton>
          </ElfDropdownMenuTrigger>
          <ElfDropdownMenuContent align="end" class="w-56">
            <ElfDropdownMenuItem @select="run(() => exportDiagram('png', project.name))">PNG</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="run(() => exportDiagram('svg', project.name))">SVG</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="run(() => exportDiagram('png', project.name, true))">PNG (açık zemin)</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="run(() => exportDiagram('svg', project.name, true))">SVG (açık zemin)</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="print">Yazdır / PDF</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="saveBom">Malzeme listesi (CSV)</ElfDropdownMenuItem>
            <ElfDropdownMenuItem @select="saveProject">Proje (JSON)</ElfDropdownMenuItem>
          </ElfDropdownMenuContent>
        </ElfDropdownMenu>
        <input ref="fileInput" type="file" accept="application/json,.json" class="hidden" aria-label="Proje dosyası seç" @change="onFile">
      </div>
    </header>
    <div class="grid min-h-0 flex-1" :class="guideOpen ? 'grid-cols-[16rem_1fr_26rem]' : 'grid-cols-[16rem_1fr_20rem]'">
      <aside class="flex min-h-0 flex-col border-r border-border p-3">
        <PartPalette class="min-h-0 flex-1" />
      </aside>
      <main class="min-h-0" aria-label="Tuval">
        <SimCanvas ref="canvas" />
      </main>
      <aside v-if="guideOpen" class="flex min-h-0 flex-col border-l border-border">
        <GuidePanel class="min-h-0 flex-1" @print="print" />
      </aside>
      <!-- The inspector takes the column; findings stay a short bar until there is something to list. -->
      <aside v-else class="flex min-h-0 flex-col border-l border-border">
        <section class="min-h-0 flex-1 overflow-y-auto p-3">
          <h2 class="mb-2 text-xs font-semibold uppercase text-muted-foreground">Seçili öğe</h2>
          <InspectorPanel @splice="(id, pair) => canvas?.spliceMid(id, pair)" />
        </section>
        <section class="max-h-[45%] min-h-0 shrink-0 overflow-y-auto border-t border-border p-3">
          <h2 class="mb-2 text-xs font-semibold uppercase text-muted-foreground">Bulgular</h2>
          <FindingsPanel @focus="canvas?.focusNode($event)" />
        </section>
      </aside>
    </div>
  </div>

  <PrintSheet v-if="printing" :image="printImage" :routes="routes()" />

  <ElfAlertDialog v-model:open="confirmNew">
    <ElfAlertDialogContent>
      <ElfAlertDialogHeader>
        <ElfAlertDialogTitle>Yeni proje açılsın mı?</ElfAlertDialogTitle>
        <ElfAlertDialogDescription>
          Mevcut devre tuvalden kaldırılır. Pişman olursan "Geri Al" ile geri getirebilirsin.
        </ElfAlertDialogDescription>
      </ElfAlertDialogHeader>
      <ElfAlertDialogFooter>
        <ElfAlertDialogCancel>Vazgeç</ElfAlertDialogCancel>
        <ElfAlertDialogAction @click="openNew">Yeni proje</ElfAlertDialogAction>
      </ElfAlertDialogFooter>
    </ElfAlertDialogContent>
  </ElfAlertDialog>

  <ElfAlertDialog :open="!!incoming" @update:open="v => v || dismiss()">
    <ElfAlertDialogContent>
      <ElfAlertDialogHeader>
        <ElfAlertDialogTitle>Bağlantıdaki proje açılsın mı?</ElfAlertDialogTitle>
        <ElfAlertDialogDescription>
          "{{ incoming?.name }}" açılırsa bu tarayıcıdaki "{{ project.name }}" projesinin yerini alır.
        </ElfAlertDialogDescription>
      </ElfAlertDialogHeader>
      <ElfAlertDialogFooter>
        <ElfAlertDialogCancel>Kendi projemde kal</ElfAlertDialogCancel>
        <ElfAlertDialogAction @click="answer(true)">Bağlantıdaki projeyi aç</ElfAlertDialogAction>
      </ElfAlertDialogFooter>
    </ElfAlertDialogContent>
  </ElfAlertDialog>

  <ElfAlertDialog :open="!!manualLink" @update:open="v => v || (manualLink = '')">
    <ElfAlertDialogContent>
      <ElfAlertDialogHeader>
        <ElfAlertDialogTitle>Bağlantıyı kopyala</ElfAlertDialogTitle>
        <ElfAlertDialogDescription>Tarayıcı panoya yazmaya izin vermedi ({{ manualLink.length }} karakter). Aşağıdan seçip kopyala.</ElfAlertDialogDescription>
      </ElfAlertDialogHeader>
      <ElfInput :model-value="manualLink" readonly aria-label="Paylaşım bağlantısı" @focus="($event.target as HTMLInputElement).select()" />
      <ElfAlertDialogFooter>
        <ElfAlertDialogCancel>Kapat</ElfAlertDialogCancel>
      </ElfAlertDialogFooter>
    </ElfAlertDialogContent>
  </ElfAlertDialog>
</template>
