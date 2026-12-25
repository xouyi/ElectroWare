<script setup lang="ts">
// Print-only pages of the "subsystem sheets" export: A4 landscape, one mechanism per page (see shared/sheets.ts).
import { lengthNote, lengthUnits } from '../../shared/bom'
import type { Project } from '../../shared/project'
import type { Pt } from '../../shared/route'
import { sheetRows } from '../../shared/sheets'
import type { Sheet } from '../../shared/sheets'

const props = defineProps<{ source: Project; pages: Sheet[]; images: string[]; routes: ReadonlyMap<string, Pt[]> }>()
const { unit } = useSettings()
const u = computed(() => lengthUnits(unit.value, uiLang.value))
const date = new Date().toLocaleDateString(uiLang.value === 'en' ? 'en-GB' : 'tr-TR')
const rows = computed(() => props.pages.map(s => (s.wires?.length ? sheetRows(props.source, s.wires, props.routes, uiLang.value) : [])))

// The drawing takes what the table leaves of the 186 mm page, within limits; a longer table flows on.
const drawingHeight = (n: number) => `${Math.min(150, Math.max(88, 160 - n * 3.7))}mm`

// The footer sits in the page margin, so it is on every printed sheet, a table's overflow pages included.
const quoted = (s: string) => `"${s.replace(/[\\"<\n\r]/g, c => `\\${c.charCodeAt(0).toString(16)} `)}"`
useHead({
  style: [{
    key: 'sheet-page',
    // The app's dark colour scheme would paint the paper's margin, and hide the footer in it.
    innerHTML: () => `@media print { :root, body, :has(> #sheet-pages) { background: #fff !important; color-scheme: light !important; } } @page { size: A4 landscape; margin: 10mm 10mm 14mm; @bottom-center { content: ${quoted(`ElectroWare · ${props.source.name} · ${L('sayfa', 'page')} `)} counter(page) " / " counter(pages); font: 8pt sans-serif; color: #000; } }`,
  }],
})
</script>

<template>
  <article id="sheet-pages" class="hidden bg-white text-xs text-black print:block">
    <section v-for="(s, i) in pages" :key="i" :class="{ 'break-before-page': i }">
      <h1 class="text-lg font-semibold">{{ s.title }}</h1>
      <p v-if="s.subtitle">{{ s.subtitle }}</p>

      <template v-if="s.kind === 'overview'">
        <p>{{ source.name }} — {{ date }}</p>
        <img v-if="images[i]" :src="images[i]" :alt="L('Devre şeması', 'Circuit diagram')" class="mt-2 h-[130mm] w-full object-contain">
        <h2 class="mt-2 font-semibold">{{ L('İçindekiler', 'Contents') }}</h2>
        <ol class="list-decimal columns-3 pl-5">
          <li v-for="(x, k) in pages.slice(1)" :key="k">{{ x.title }}</li>
        </ol>
      </template>

      <div v-else-if="s.kind === 'checklist'" class="mt-2 columns-2 gap-8">
        <div v-for="g in s.checklist" :key="g.title" class="mb-3">
          <h2 class="break-after-avoid font-semibold">{{ g.title }}</h2>
          <ul>
            <li v-for="(item, k) in g.items" :key="k" class="mt-1 flex break-inside-avoid gap-2">
              <span class="mt-0.5 size-3 shrink-0 border border-black" />
              <span>{{ item }}</span>
            </li>
          </ul>
        </div>
        <p class="mt-2 break-inside-avoid border-t border-black pt-1">{{ L('Esas olan oyun kılavuzudur; bu liste yalnız yardımcıdır.', 'The game manual is the authority; this list is an aid.') }}</p>
      </div>

      <template v-else>
        <img v-if="images[i]" :src="images[i]" :alt="s.title" class="mt-2 w-full object-contain" :style="{ height: drawingHeight(rows[i]?.length ?? 0) }">
        <table v-if="rows[i]?.length" class="mt-2 w-full border-collapse text-left text-[8pt] leading-tight">
          <thead>
            <tr>
              <th v-for="h in [L('Nereden', 'From'), L('Nereye', 'To'), L('Kalınlık', 'Gauge'), L('Renk', 'Colour'), L('Kanal · sigorta', 'Channel · fuse'), `${L('Uzunluk', 'Length')} (${u.group})`]" :key="h" class="border border-black px-1">{{ h }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows[i]" :key="r.id" class="break-inside-avoid">
              <td class="border border-black px-1">{{ r.from }}</td>
              <td class="border border-black px-1">{{ r.to }}</td>
              <td class="border border-black px-1 whitespace-nowrap">{{ r.awg }}</td>
              <td class="border border-black px-1">{{ r.color }}</td>
              <td class="border border-black px-1">{{ r.protection }}</td>
              <td class="border border-black px-1">{{ u.groupOf(r.mm) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="rows[i]?.length" class="text-[7pt]">{{ lengthNote(unit, uiLang) }}</p>
      </template>
    </section>
  </article>
</template>
