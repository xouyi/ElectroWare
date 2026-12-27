<script setup lang="ts">
// Power budget per channel (see shared/budget.ts).
import { budget, MAIN_BREAKER_AMPS } from '../../shared/budget'
import type { BudgetRow } from '../../shared/budget'
import { decimal } from '../../shared/units'

const emit = defineEmits<{ focus: [id: string] }>()
const { project } = useProject()
const data = computed(() => budget(project.value, uiLang.value))
const amps = (n: number) => `${decimal(n, uiLang.value)} A`
const drawText = (r: BudgetRow) => {
  if (r.limited) return L('sigortayla sınırlı', 'limited by the breaker')
  if (r.draw === undefined) return '—'
  return `${r.upper ? '≤ ' : ''}${amps(r.draw)}${r.partial ? ' + ?' : ''}`
}
const flagText = (f: BudgetRow['flags'][number]) => ({
  over: L('Sürekli çekiş sigortayı aşıyor', 'Steady draw is above the breaker'),
  nofuse: L('Sigorta yok', 'No fuse'),
  controllers: L('Kanalda birden fazla motor sürücüsü', 'More than one motor controller on this channel'),
})[f]
</script>

<template>
  <p v-if="!data.rows.length" class="p-3 text-muted-foreground">{{ L('Beslenen kanal yok: bir güç dağıtım kartı koyup kanallarına kablo bağla.', 'No fed channel yet: place a power distribution board and wire its channels.') }}</p>
  <template v-else>
    <table class="w-full border-collapse text-left">
      <thead class="sticky top-0 bg-background text-xs uppercase text-muted-foreground">
        <tr>
          <th v-for="h in [L('Kanal', 'Channel'), L('Sigorta', 'Fuse'), L('En ince kablo', 'Thinnest wire'), L('Parçalar', 'Parts'), L('Sürekli çekiş', 'Steady draw')]" :key="h" class="border-b border-border px-3 py-2 font-semibold">{{ h }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in data.rows" :key="r.sourceId + r.channel" class="align-middle hover:bg-accent/40">
          <td class="whitespace-nowrap border-b border-border px-3 py-2">
            <button type="button" class="text-left font-medium underline-offset-2 hover:underline pointer-coarse:min-h-11" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', r.sourceId)">{{ r.source }}</button>
            <span class="ml-1 font-mono">{{ r.channel }}</span>
          </td>
          <td class="whitespace-nowrap border-b border-border px-3 py-2 font-mono tabular-nums">{{ r.amps === undefined ? '—' : amps(r.amps) }}</td>
          <td class="whitespace-nowrap border-b border-border px-3 py-2 font-mono tabular-nums">{{ r.awg === undefined ? '—' : `${r.awg} AWG` }}</td>
          <td class="border-b border-border px-3 py-2">
            <span v-if="!r.loads.length">—</span>
            <div v-else class="flex flex-wrap gap-x-3">
              <button v-for="l in r.loads" :key="l.id" type="button" class="text-left underline-offset-2 hover:underline pointer-coarse:min-h-11" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', l.id)">{{ l.name }}</button>
            </div>
            <p v-for="f in r.flags" :key="f" class="text-xs font-medium text-destructive">{{ flagText(f) }}</p>
          </td>
          <td class="border-b border-border px-3 py-2 tabular-nums">{{ drawText(r) }}</td>
        </tr>
      </tbody>
    </table>
    <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 p-3">
      <dt>{{ L('Motor kanallarındaki sigortalar', 'Breakers on motor channels') }}</dt>
      <dd class="font-mono tabular-nums">{{ amps(data.motorAmps) }}</dd>
      <dt>{{ L('Bilinen sürekli çekiş', 'Known steady draw') }}</dt>
      <dd class="font-mono tabular-nums">{{ amps(data.knownDraw) }}</dd>
      <dt>{{ L('Ana şalter', 'Main breaker') }}</dt>
      <dd class="font-mono tabular-nums">{{ amps(MAIN_BREAKER_AMPS) }}</dd>
    </dl>
    <p class="max-w-2xl px-3 pb-3 text-xs text-muted-foreground">{{ L('Sigortaların toplamı ana şalterin değerini aşabilir: her sigorta kendi kablosunu korur ve motorlar aynı anda sigorta sınırında sürekli akım çekmez, bu yüzden normaldir.', 'The breakers may add up to more than the main breaker: each one protects its own wire and the motors do not all draw their limit at once, so this is normal.') }} {{ L('≤: kuralların istediği koruma değeri, ölçüm değil. + ?: kanaldaki bazı parçaların çekişi bilinmiyor.', '≤: the protection the rules ask for, not a measurement. + ?: the draw of some parts on the channel is not known.') }}</p>
  </template>
</template>
