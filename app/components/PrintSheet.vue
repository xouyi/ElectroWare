<script setup lang="ts">
import { buildBom, lengthNote, lengthUnits, wireTotals } from '../../shared/bom'
import { catalog } from '../../shared/catalog'
import { stepLines, wireLine } from '../../shared/guide'
import { nodesInZone } from '../../shared/project'
import type { Pt } from '../../shared/route'

const props = defineProps<{ image: string; routes: ReadonlyMap<string, Pt[]> }>()
const { project, findings } = useProject()
const { steps, done, printGuide } = useGuide()
const { unit } = useSettings()
const lines = computed(() => new Map(steps.value.map(s => [s.id, stepLines(s, unit.value, uiLang.value)])))
const bom = computed(() => buildBom(project.value))
const wires = computed(() => wireTotals(project.value, props.routes, uiLang.value))
const u = computed(() => lengthUnits(unit.value, uiLang.value))
const date = new Date().toLocaleDateString(uiLang.value === 'en' ? 'en-GB' : 'tr-TR')
const protection = (c: { type: 'ato' | 'atm'; amps: number | undefined }) =>
  c.amps === undefined ? '—' : `${c.amps} A ${c.type === 'ato' ? L('şalter', 'breaker') : L('sigorta', 'fuse')}`
/** Part name -> the zones holding at least one such part (only when the project has zones). */
const zonesOf = computed(() => {
  const m = new Map<string, string[]>()
  for (const z of project.value.zones ?? []) {
    for (const id of nodesInZone(project.value, z.id)) {
      const name = catalog[project.value.nodes.find(n => n.id === id)!.device]!.name
      if (!m.get(name)?.includes(z.name)) m.set(name, [...m.get(name) ?? [], z.name])
    }
  }
  return m
})
const channelNo = (id: string) => L(`Kanal ${Number(id.replace(/\D/g, ''))}`, `Channel ${Number(id.replace(/\D/g, ''))}`)
</script>

<template>
  <!-- Print-only page: white paper, black ink (the app itself is dark on screen). -->
  <article id="print-sheet" class="hidden bg-white p-6 text-sm text-black print:block">
    <h1 class="text-xl font-semibold">{{ project.name }}</h1>
    <p class="mb-4 text-xs">ElectroWare — {{ date }}</p>
    <img v-if="image" :src="image" :alt="L('Devre şeması', 'Circuit diagram')" class="mb-4 max-h-[45vh] w-full border border-black object-contain">

    <!-- Zone and note text is too small to read in the scaled diagram, so it is also listed. -->
    <template v-if="project.zones?.length || project.notes?.some(n => n.text)">
      <h2 class="font-semibold">{{ L('Alanlar ve notlar', 'Zones and notes') }}</h2>
      <ul class="mt-1 list-disc pl-5">
        <li v-for="z in project.zones" :key="z.id" class="break-inside-avoid"><span class="font-semibold">{{ z.name || L('Alan', 'Zone') }}</span><template v-if="z.description"> — {{ z.description }}</template></li>
        <li v-for="n in project.notes?.filter(x => x.text)" :key="n.id" class="break-inside-avoid whitespace-pre-line">{{ L('Not', 'Note') }}: {{ n.text }}</li>
      </ul>
    </template>

    <h2 class="mt-4 font-semibold">{{ L('Parça listesi', 'Parts list') }}</h2>
    <table class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-black p-1">{{ L('Parça', 'Part') }}</th><th class="w-20 border border-black p-1">{{ L('Adet', 'Qty') }}</th>
          <th v-if="project.zones?.length" class="border border-black p-1">{{ L('Alan', 'Zone') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in bom.parts" :key="p.name" class="break-inside-avoid">
          <td class="border border-black p-1">{{ p.name }}</td><td class="border border-black p-1">{{ p.count }}</td>
          <td v-if="project.zones?.length" class="border border-black p-1">{{ zonesOf.get(p.name)?.join(', ') || '—' }}</td>
        </tr>
      </tbody>
    </table>

    <template v-if="wires.perAwg.length">
      <h2 class="mt-4 font-semibold">{{ L('Toplam kablo', 'Total wire') }}</h2>
      <table class="w-full border-collapse text-left">
        <thead><tr><th class="border border-black p-1">{{ L('Kalınlık', 'Gauge') }}</th><th class="w-40 border border-black p-1">{{ L('Uzunluk', 'Length') }} ({{ u.total }})</th></tr></thead>
        <tbody>
          <tr v-for="a in wires.perAwg" :key="a.awg" class="break-inside-avoid"><td class="border border-black p-1">{{ a.awg }} AWG</td><td class="border border-black p-1">{{ u.totalOf(a.mm) }}</td></tr>
          <tr class="break-inside-avoid font-semibold"><td class="border border-black p-1">{{ L('Toplam', 'Total') }}</td><td class="border border-black p-1">{{ u.totalOf(wires.totalMm) }}</td></tr>
        </tbody>
      </table>
      <p class="mt-1 text-xs">{{ lengthNote(unit, uiLang) }}</p>
    </template>

    <h2 v-if="bom.channels.length" class="mt-4 font-semibold">{{ L('Güç dağıtım kanalları', 'Power distribution channels') }}</h2>
    <table v-if="bom.channels.length" class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-black p-1">{{ L('Kanal', 'Channel') }}</th><th class="border border-black p-1">{{ L('Koruma', 'Protection') }}</th>
          <th class="border border-black p-1">{{ L('Yük', 'Load') }}</th><th class="border border-black p-1">{{ L('Kablo', 'Wire') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in bom.channels" :key="c.channel" class="break-inside-avoid">
          <td class="border border-black p-1">{{ channelNo(c.channel) }}</td>
          <td class="border border-black p-1">{{ protection(c) }}</td>
          <td class="border border-black p-1">{{ c.load || '—' }}</td>
          <td class="border border-black p-1">{{ c.awg === undefined ? '—' : `${c.awg} AWG` }}</td>
        </tr>
      </tbody>
    </table>

    <h2 v-if="bom.canDevices.length" class="mt-4 font-semibold">{{ L('CAN cihazları', 'CAN devices') }}</h2>
    <table v-if="bom.canDevices.length" class="w-full border-collapse text-left">
      <thead><tr><th class="border border-black p-1">{{ L('Cihaz', 'Device') }}</th><th class="w-24 border border-black p-1">CAN ID</th></tr></thead>
      <tbody>
        <tr v-for="(d, i) in bom.canDevices" :key="i" class="break-inside-avoid"><td class="border border-black p-1">{{ d.name }}</td><td class="border border-black p-1">{{ d.canId ?? '—' }}</td></tr>
      </tbody>
    </table>

    <h2 class="mt-4 font-semibold">{{ L('Bulgular', 'Findings') }}</h2>
    <p v-if="!findings">{{ L('Doğrulama çalıştırılmadı.', 'The check has not been run.') }}</p>
    <p v-else-if="!project.nodes.length">{{ L('Tuval boş.', 'The canvas is empty.') }}</p>
    <p v-else-if="!findings.length">{{ L('Devre temel kontrollerden geçti.', 'The circuit passes the basic checks.') }}</p>
    <ul v-else class="list-disc pl-5">
      <li v-for="(f, i) in findings" :key="i">{{ f.severity === 'error' ? L('Hata', 'Error') : L('Uyarı', 'Warning') }} ({{ f.rule === 'iyi-uygulama' ? L('iyi-uygulama', 'best practice') : f.rule }}): {{ f.message }}</li>
    </ul>

    <template v-if="printGuide && steps[0]?.id !== 'empty'">
      <h2 class="mt-6 break-before-page font-semibold">{{ L('Kurulum rehberi', 'Build guide') }}</h2>
      <section v-for="(s, i) in steps" :key="s.id" class="mt-3 break-inside-avoid">
        <h3 class="font-semibold">{{ i + 1 }}. {{ s.title }}</h3>
        <p v-if="s.intro" class="text-xs">{{ s.intro }}</p>
        <p v-if="lines.get(s.id)?.common.length" class="text-xs">{{ L('Her kabloda —', 'On every wire —') }} {{ lines.get(s.id)!.common.join('; ') }}</p>
        <ul class="mt-1">
          <li v-for="it in s.items" :key="it.id" class="mb-1">
            {{ done.has(it.id) ? '☑' : '☐' }} <template v-if="it.zones?.length">[{{ it.zones.join(', ') }}] </template>{{ it.text }}
            <span v-if="it.wire" class="block pl-5 text-xs">{{ [wireLine(it.wire, uiLang), ...(lines.get(s.id)?.items.get(it.id) ?? [])].join(' — ') }}</span>
          </li>
        </ul>
      </section>
    </template>
  </article>
</template>
