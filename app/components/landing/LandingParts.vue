<script setup lang="ts">
// The catalog as a reference table, straight from the data the simulator uses.
import { PALETTE_GROUPS, catalog, paletteGroup } from '../../../shared/catalog'
import type { DeviceDef } from '../../../shared/catalog'
import type { Content } from './content'

defineProps<{ t: Content }>()
const base = useRuntimeConfig().app.baseURL

/** Thickest to thinnest wire the part's terminals take, over every terminal that states a range. */
function gauge(ds: DeviceDef[]) {
  const all = ds.flatMap(d => d.ports.flatMap(p => p.awg ?? []))
  if (!all.length) return '–'
  const [a, b] = [Math.min(...all), Math.max(...all)]
  return a === b ? `${a}` : `${a}–${b}`
}
const pins = (ds: DeviceDef[]) => [...new Set(ds.map(d => d.ports.length))].sort((a, b) => a - b).join('/')
const row = (name: string, ds: DeviceDef[]) => ({ id: ds[0]!.id, image: ds[0]!.image, name, pins: pins(ds), gauge: gauge(ds) })

const groups = PALETTE_GROUPS.map((id) => {
  const all = Object.values(catalog).filter(d => paletteGroup(d) === id)
  // The WAGO 221 sizes differ only in ports and gauge: one row lists the models.
  const wago = all.filter(d => d.role === 'junction')
  const rows = all.filter(d => d.role !== 'junction').map(d => row(d.name, [d]))
  if (wago.length) rows.unshift(row(`WAGO 221-${wago.map(d => /221-(\d+)/.exec(d.name)?.[1]).join(', ')}`, wago))
  return { id, rows }
})
const columns = [groups.slice(0, 2), groups.slice(2)]
// A part added to the catalog before its small picture was made shows the full one.
const full = (e: Event, src?: string) => { const el = e.target as HTMLImageElement; if (src && !el.src.endsWith(src)) el.src = base + src.slice(1) }
</script>

<template>
  <div class="grid gap-x-8 lg:grid-cols-2">
    <table v-for="(col, i) in columns" :key="i" class="w-full table-fixed border-collapse self-start text-left">
      <colgroup><col class="w-14"><col><col class="w-12 sm:w-20"><col class="w-18"></colgroup>
      <thead :class="i ? 'max-lg:sr-only' : ''">
        <tr class="border-b-2 border-foreground text-sm">
          <th scope="col" class="py-2"><span class="sr-only">{{ t.partsHead.part }}</span></th>
          <th scope="col" class="py-2 font-semibold">{{ t.partsHead.part }}</th>
          <th scope="col" class="py-2 text-right font-semibold">{{ t.partsHead.terminals }}</th>
          <th scope="col" class="py-2 text-right font-semibold">{{ t.partsHead.gauge }}</th>
        </tr>
      </thead>
      <tbody v-for="g in col" :key="g.id">
        <tr class="border-b border-border">
          <th scope="rowgroup" colspan="4" class="pb-2 pt-6 text-lg font-semibold">{{ t.categories[g.id] }}</th>
        </tr>
        <tr v-for="r in g.rows" :key="r.id" class="border-b border-border">
          <td class="py-1.5"><img :src="`${base}landing/parts/${r.id}.webp`" alt="" width="40" height="40" loading="lazy" class="size-10 object-contain" @error="full($event, r.image)"></td>
          <th scope="row" class="py-1.5 pr-3 font-normal leading-snug">{{ r.name }}</th>
          <td class="py-1.5 text-right font-mono text-sm text-muted-foreground">{{ r.pins }}</td>
          <td class="py-1.5 text-right font-mono text-sm">{{ r.gauge }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
