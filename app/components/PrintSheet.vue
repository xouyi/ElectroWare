<script setup lang="ts">
import { buildBom } from '../../shared/bom'
import { catalog } from '../../shared/catalog'
import { nodesInZone } from '../../shared/project'

defineProps<{ image: string }>()
const { project, findings } = useProject()
const bom = computed(() => buildBom(project.value))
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
    <p class="mb-4 text-xs">Novatron Sim — {{ date }}</p>
    <img v-if="image" :src="image" alt="Devre şeması" class="mb-4 max-h-[45vh] w-full border border-black object-contain">

    <h2 class="mt-4 font-semibold">Parça listesi</h2>
    <table class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-black p-1">Parça</th><th class="w-20 border border-black p-1">Adet</th>
          <th v-if="project.zones?.length" class="border border-black p-1">Alan</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in bom.parts" :key="p.name">
          <td class="border border-black p-1">{{ p.name }}</td><td class="border border-black p-1">{{ p.count }}</td>
          <td v-if="project.zones?.length" class="border border-black p-1">{{ zonesOf.get(p.name)?.join(', ') || '—' }}</td>
        </tr>
      </tbody>
    </table>

    <h2 class="mt-4 font-semibold">Güç dağıtım kanalları</h2>
    <table class="w-full border-collapse text-left">
      <thead>
        <tr>
          <th class="border border-black p-1">Kanal</th><th class="border border-black p-1">Koruma</th>
          <th class="border border-black p-1">Yük</th><th class="border border-black p-1">Kablo</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in bom.channels" :key="c.channel">
          <td class="border border-black p-1">{{ channelNo(c.channel) }}</td>
          <td class="border border-black p-1">{{ protection(c) }}</td>
          <td class="border border-black p-1">{{ c.load || '—' }}</td>
          <td class="border border-black p-1">{{ c.awg === undefined ? '—' : `${c.awg} AWG` }}</td>
        </tr>
      </tbody>
    </table>

    <h2 class="mt-4 font-semibold">CAN cihazları</h2>
    <table class="w-full border-collapse text-left">
      <thead><tr><th class="border border-black p-1">Cihaz</th><th class="w-24 border border-black p-1">CAN ID</th></tr></thead>
      <tbody>
        <tr v-for="(d, i) in bom.canDevices" :key="i"><td class="border border-black p-1">{{ d.name }}</td><td class="border border-black p-1">{{ d.canId ?? '—' }}</td></tr>
      </tbody>
    </table>

    <h2 class="mt-4 font-semibold">Bulgular</h2>
    <p v-if="!findings">Doğrulama çalıştırılmadı.</p>
    <p v-else-if="!project.nodes.length">Tuval boş.</p>
    <p v-else-if="!findings.length">Devre temel kontrollerden geçti.</p>
    <ul v-else class="list-disc pl-5">
      <li v-for="(f, i) in findings" :key="i">{{ f.severity === 'error' ? 'Hata' : 'Uyarı' }} ({{ f.rule }}): {{ f.message }}</li>
    </ul>
  </article>
</template>
