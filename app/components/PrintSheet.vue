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
const lines = computed(() => new Map(steps.value.map(s => [s.id, stepLines(s, unit.value)])))
const bom = computed(() => buildBom(project.value))
const wires = computed(() => wireTotals(project.value, props.routes))
const u = computed(() => lengthUnits(unit.value))
const date = new Date().toLocaleDateString('tr-TR')
const protection = (c: { type: 'ato' | 'atm'; amps: number | undefined }) =>
  c.amps === undefined ? '—' : `${c.amps} A ${c.type === 'ato' ? 'şalter' : 'sigorta'}`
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
const channelNo = (id: string) => `Kanal ${Number(id.replace(/\D/g, ''))}`
</script>

<template>
  <!-- Print-only page: white paper, black ink (the app itself is dark on screen). -->
  <article id="print-sheet" class="hidden bg-white p-6 text-sm text-black print:block">
    <h1 class="text-xl font-semibold">{{ project.name }}</h1>
    <p class="mb-4 text-xs">ElectroWare — {{ date }}</p>
    <img v-if="image" :src="image" alt="Devre şeması" class="mb-4 max-h-[45vh] w-full border border-black object-contain">

    <!-- Zone and note text is too small to read in the scaled diagram, so it is also listed. -->
    <template v-if="project.zones?.length || project.notes?.some(n => n.text)">
      <h2 class="font-semibold">Alanlar ve notlar</h2>
      <ul class="mt-1 list-disc pl-5">
        <li v-for="z in project.zones" :key="z.id" class="break-inside-avoid"><span class="font-semibold">{{ z.name || 'Alan' }}</span><template v-if="z.description"> — {{ z.description }}</template></li>
        <li v-for="n in project.notes?.filter(x => x.text)" :key="n.id" class="break-inside-avoid whitespace-pre-line">Not: {{ n.text }}</li>
      </ul>
    </template>

    <h2 class="mt-4 font-semibold">Parça listesi</h2>
    <table class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-black p-1">Parça</th><th class="w-20 border border-black p-1">Adet</th>
          <th v-if="project.zones?.length" class="border border-black p-1">Alan</th>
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
      <h2 class="mt-4 font-semibold">Toplam kablo</h2>
      <table class="w-full border-collapse text-left">
        <thead><tr><th class="border border-black p-1">Kalınlık</th><th class="w-40 border border-black p-1">Uzunluk ({{ u.total }})</th></tr></thead>
        <tbody>
          <tr v-for="a in wires.perAwg" :key="a.awg" class="break-inside-avoid"><td class="border border-black p-1">{{ a.awg }} AWG</td><td class="border border-black p-1">{{ u.totalOf(a.mm) }}</td></tr>
          <tr class="break-inside-avoid font-semibold"><td class="border border-black p-1">Toplam</td><td class="border border-black p-1">{{ u.totalOf(wires.totalMm) }}</td></tr>
        </tbody>
      </table>
      <p class="mt-1 text-xs">{{ lengthNote(unit) }}</p>
    </template>

    <h2 v-if="bom.channels.length" class="mt-4 font-semibold">Güç dağıtım kanalları</h2>
    <table v-if="bom.channels.length" class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-black p-1">Kanal</th><th class="border border-black p-1">Koruma</th>
          <th class="border border-black p-1">Yük</th><th class="border border-black p-1">Kablo</th>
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

    <h2 v-if="bom.canDevices.length" class="mt-4 font-semibold">CAN cihazları</h2>
    <table v-if="bom.canDevices.length" class="w-full border-collapse text-left">
      <thead><tr><th class="border border-black p-1">Cihaz</th><th class="w-24 border border-black p-1">CAN ID</th></tr></thead>
      <tbody>
        <tr v-for="(d, i) in bom.canDevices" :key="i" class="break-inside-avoid"><td class="border border-black p-1">{{ d.name }}</td><td class="border border-black p-1">{{ d.canId ?? '—' }}</td></tr>
      </tbody>
    </table>

    <h2 class="mt-4 font-semibold">Bulgular</h2>
    <p v-if="!findings">Doğrulama çalıştırılmadı.</p>
    <p v-else-if="!project.nodes.length">Tuval boş.</p>
    <p v-else-if="!findings.length">Devre temel kontrollerden geçti.</p>
    <ul v-else class="list-disc pl-5">
      <li v-for="(f, i) in findings" :key="i">{{ f.severity === 'error' ? 'Hata' : 'Uyarı' }} ({{ f.rule }}): {{ f.message }}</li>
    </ul>

    <template v-if="printGuide && steps[0]?.id !== 'empty'">
      <h2 class="mt-6 break-before-page font-semibold">Kurulum rehberi</h2>
      <section v-for="(s, i) in steps" :key="s.id" class="mt-3 break-inside-avoid">
        <h3 class="font-semibold">{{ i + 1 }}. {{ s.title }}</h3>
        <p v-if="s.intro" class="text-xs">{{ s.intro }}</p>
        <p v-if="lines.get(s.id)?.common.length" class="text-xs">Her kabloda — {{ lines.get(s.id)!.common.join('; ') }}</p>
        <ul class="mt-1">
          <li v-for="it in s.items" :key="it.id" class="mb-1">
            {{ done.has(it.id) ? '☑' : '☐' }} <template v-if="it.zones?.length">[{{ it.zones.join(', ') }}] </template>{{ it.text }}
            <span v-if="it.wire" class="block pl-5 text-xs">{{ [wireLine(it.wire), ...(lines.get(s.id)?.items.get(it.id) ?? [])].join(' — ') }}</span>
          </li>
        </ul>
      </section>
    </template>
  </article>
</template>
