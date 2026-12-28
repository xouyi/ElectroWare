<script setup lang="ts">
// The "battery" tab: will the robot brown out, and which wires lose the most (see shared/engine/estimate.ts).
import { lengthUnits } from '../../shared/bom'
import { BROWNOUT_VOLTS, DEFAULT_BATTERY, RECOVERY_VOLTS, estimatePower } from '../../shared/engine/estimate'
import { ESTIMATE_LIMITS } from '../../shared/project'
import type { BatteryModel, PortRef } from '../../shared/project'
import type { Pt } from '../../shared/route'
import { partNames } from '../../shared/sheets'
import { portLabel } from '../../shared/wireInfo'
import { catalog } from '../../shared/catalog'

const props = defineProps<{ routes: ReadonlyMap<string, Pt[]> }>()
const emit = defineEmits<{ focus: [id: string] }>()
const { project, patchNode, patchWire, setSupplyAmps, setBattery } = useProject()
const { unit } = useSettings()

const estimate = computed(() => estimatePower(project.value, props.routes))
const battery = computed(() => project.value.battery ?? DEFAULT_BATTERY)
const names = computed(() => partNames(project.value))
const units = computed(() => lengthUnits(unit.value, uiLang.value))
const mmPerUnit = computed(() => (unit.value === 'metric' ? 10 : 25.4))

const num = (v: number, digits: number) => (uiLang.value === 'en' ? v.toFixed(digits) : v.toFixed(digits).replace('.', ','))
const volts = (v: number | undefined, digits = 1) => (v === undefined ? '—' : `${num(v, digits)} V`)

const VERDICTS = computed(() => ({
  ok: { variant: 'success', text: L('Brownout beklenmez', 'No brownout expected') },
  tight: { variant: 'warning', text: L('Brownout sınırına yakın', 'Close to a brownout') },
  brownout: { variant: 'destructive', text: L('Bu yükte brownout yaşar', 'Browns out at this load') },
} as const))
const verdict = computed(() => estimate.value.verdict && VERDICTS.value[estimate.value.verdict])
const advice = computed(() => {
  const { verdict: v, safeLimit } = estimate.value
  if (v !== 'brownout') return ''
  return safeLimit
    ? L(`Çalışan her motoru en çok ${safeLimit} A ile sınırlarsan sınırın üstünde kalır.`, `Limiting every running motor to at most ${safeLimit} A keeps it above the limit.`)
    : L('Bu akü ve kablolarla motor akımını sınırlamak yetmez.', 'With this battery and wiring, limiting motor current is not enough.')
})

const BATTERY_FIELDS = computed<{ key: keyof BatteryModel; label: string; step: number }[]>(() => [
  { key: 'volts', label: L('Akü gerilimi, yüksüz (V)', 'Battery voltage, no load (V)'), step: 0.1 },
  { key: 'milliohms', label: L('Akü iç direnci (mΩ)', 'Battery internal resistance (mΩ)'), step: 1 },
  { key: 'otherAmps', label: L('Motorlar dışındaki akım (A)', 'Current besides motors (A)'), step: 1 },
])

/** The typed number held inside its limits; undefined when the field was emptied. The field then shows what is stored. */
function typed(e: Event, key: keyof typeof ESTIMATE_LIMITS, scale = 1): number | undefined {
  const text = (e.target as HTMLInputElement).value.trim()
  const n = Number(text) * scale
  const [min, max] = ESTIMATE_LIMITS[key]
  return text === '' || !Number.isFinite(n) ? undefined : Math.min(max, Math.max(min, n))
}
/** Writes the stored value back into a field whose text was emptied or clamped without changing the project. */
async function show(e: Event, value: () => string | number) {
  await nextTick()
  ;(e.target as HTMLInputElement).value = String(value())
}
function onBattery(e: Event, key: keyof BatteryModel) {
  setBattery({ ...battery.value, [key]: typed(e, key) ?? DEFAULT_BATTERY[key] })
  void show(e, () => battery.value[key])
}
const limitOf = (id: string) => project.value.nodes.find(n => n.id === id)?.supplyAmps ?? ''
function onLimit(e: Event, id: string) {
  setSupplyAmps([id], typed(e, 'supplyAmps'))
  void show(e, () => limitOf(id))
}
function onAllLimits(e: Event) {
  const amps = typed(e, 'supplyAmps')
  if (amps !== undefined) setSupplyAmps(estimate.value.motors.map(m => m.id), amps)
  void show(e, () => '')
}
const lengthOf = (id: string) => {
  const mm = project.value.wires.find(w => w.id === id)?.lengthMm
  return mm === undefined ? '' : units.value.groupOf(mm)
}
function onLength(e: Event, id: string) {
  patchWire(id, { lengthMm: typed(e, 'lengthMm', mmPerUnit.value) })
  void show(e, () => lengthOf(id))
}

const pinText = ([id, port]: PortRef) => {
  const def = catalog[project.value.nodes.find(n => n.id === id)!.device]!
  return `${names.value.get(id)} ${portLabel(def.ports.find(x => x.id === port)!.label, uiLang.value)}`
}
const wires = computed(() => estimate.value.wires.map((x) => {
  const w = project.value.wires.find(v => v.id === x.id)!
  return { ...x, awg: w.awg, name: `${pinText(w.from)} → ${pinText(w.to)}`, node: w.to[0] }
}))
</script>

<template>
  <div class="flex h-full flex-col overflow-auto bg-background text-sm">
    <div class="flex flex-col gap-3 border-b border-border p-3">
      <h2 class="font-semibold">{{ L('Akü ve voltaj düşümü', 'Battery and voltage drop') }}</h2>
      <div v-if="verdict" role="status" class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ElfBadge :variant="verdict.variant">{{ verdict.text }}</ElfBadge>
        <span v-if="advice">{{ advice }}</span>
      </div>
      <p v-else role="status" class="text-muted-foreground">{{ L('Gerilimi hesaplamak için aküyü, ana şalteri ve güç dağıtım kartını birbirine bağla.', 'Connect the battery, main breaker and power distribution board to estimate the voltage.') }}</p>
      <dl class="grid grid-cols-2 gap-x-6 gap-y-2 lg:grid-cols-4">
        <div>
          <dt class="text-xs text-muted-foreground">{{ L('Toplam akım', 'Total current') }}</dt>
          <dd class="font-mono text-lg tabular-nums">{{ num(estimate.totalAmps, 0) }} A</dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">{{ L('Brownout akımı', 'Brownout current') }}</dt>
          <dd class="font-mono text-lg tabular-nums">{{ estimate.maxAmps === undefined ? '—' : `${num(estimate.maxAmps, 0)} A` }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">{{ L('Akü uçlarında', 'At the battery') }}</dt>
          <dd class="font-mono text-lg tabular-nums">{{ volts(estimate.batteryVolts) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">{{ L(`Güç dağıtımında (sınır ${num(BROWNOUT_VOLTS, 2)} V)`, `At power distribution (limit ${num(BROWNOUT_VOLTS, 2)} V)`) }}</dt>
          <dd class="font-mono text-lg tabular-nums">{{ volts(estimate.pdVolts, 2) }}</dd>
        </div>
      </dl>
      <div class="grid gap-3 sm:grid-cols-3">
        <ElfField v-for="f in BATTERY_FIELDS" :key="f.key" :label="f.label">
          <ElfFieldControl>
            <ElfInput type="number" :min="ESTIMATE_LIMITS[f.key][0]" :max="ESTIMATE_LIMITS[f.key][1]" :step="f.step" :model-value="battery[f.key]" @change="onBattery($event, f.key)" />
          </ElfFieldControl>
        </ElfField>
      </div>
      <p class="max-w-prose text-xs text-muted-foreground">
        {{ L(
          `İşaretli motorların hepsi aynı anda akım sınırına dayanmış sayılır. Yeni bir akü 11-12 mΩ ölçülür, eskidikçe artar. Sigorta, konnektör ve motor fazı kayıpları hesaba katılmaz; gerçek gerilim biraz daha düşük olabilir. Brownout ${num(BROWNOUT_VOLTS, 2)} V altında başlar, ${num(RECOVERY_VOLTS, 1)} V üstünde biter.`,
          `Every ticked motor is taken to be at its current limit at the same moment. A new battery measures 11-12 mΩ and rises with age. Breaker, connector and motor phase losses are left out, so the real voltage can be a little lower. A brownout starts below ${num(BROWNOUT_VOLTS, 2)} V and ends above ${num(RECOVERY_VOLTS, 1)} V.`) }}
      </p>
    </div>

    <section class="border-b border-border p-3">
      <div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h3 class="font-semibold">{{ L('Motorlar', 'Motors') }}</h3>
        <label v-if="estimate.motors.length > 1" class="flex items-center gap-2 text-xs">
          {{ L('Hepsinin sınırı (A)', 'Limit for all (A)') }}
          <ElfInput type="number" class="h-8 w-20" :min="ESTIMATE_LIMITS.supplyAmps[0]" :max="ESTIMATE_LIMITS.supplyAmps[1]" @change="onAllLimits" />
        </label>
      </div>
      <p v-if="!estimate.motors.length" class="text-muted-foreground">{{ L('Tuvalde motor sürücüsü yok.', 'No motor controllers on the canvas.') }}</p>
      <template v-else>
        <p class="mb-2 max-w-prose text-xs text-muted-foreground">
          {{ L(
            'Koddaki besleme (supply) akım sınırını gir. Boş bırakılan motor, kanalının sigortası kadar (en çok 40 A) sayılır. SPARK MAX ve SPARK Flex\'teki Smart Current Limit motor akımını sınırlar; aküden çekilen akım bunu aşmaz, düşük hızda çok daha azdır.',
            'Enter the supply current limit from your code. A motor left empty counts as the breaker on its channel, at most 40 A. Smart Current Limit on SPARK MAX and SPARK Flex limits motor current; battery current stays at or below it, and far below at low speed.') }}
        </p>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-left">
            <thead class="text-xs text-muted-foreground">
              <tr>
                <th class="border-b border-border py-2 pr-3 font-semibold">{{ L('Çalışıyor', 'Running') }}</th>
                <th class="border-b border-border px-3 py-2 font-semibold">{{ L('Motor', 'Motor') }}</th>
                <th class="border-b border-border px-3 py-2 font-semibold">{{ L('Sınır (A)', 'Limit (A)') }}</th>
                <th class="border-b border-border px-3 py-2 text-right font-semibold">{{ L('Kablo kaybı', 'Wire loss') }}</th>
                <th class="border-b border-border px-3 py-2 text-right font-semibold">{{ L('Motorda', 'At the motor') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in estimate.motors" :key="m.id" class="hover:bg-accent/40">
                <td class="border-b border-border py-1.5 pr-3">
                  <ElfSwitch :model-value="!m.idle" :aria-label="L(`${names.get(m.id)} çalışıyor`, `${names.get(m.id)} running`)" @update:model-value="patchNode(m.id, { idle: $event ? undefined : true })" />
                </td>
                <td class="border-b border-border px-3 py-1.5">
                  <button type="button" class="text-left font-medium underline-offset-2 hover:underline" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', m.id)">{{ names.get(m.id) }}</button>
                </td>
                <td class="border-b border-border px-3 py-1.5">
                  <ElfInput type="number" class="h-8 w-20" :min="ESTIMATE_LIMITS.supplyAmps[0]" :max="ESTIMATE_LIMITS.supplyAmps[1]" :placeholder="String(m.amps)" :model-value="m.set ? m.amps : ''" :aria-label="L(`${names.get(m.id)} akım sınırı (A)`, `${names.get(m.id)} current limit (A)`)" @change="onLimit($event, m.id)" />
                </td>
                <td v-if="!m.fed" colspan="2" class="border-b border-border px-3 py-1.5 text-right text-muted-foreground">{{ L('beslenmiyor, sayılmadı', 'not fed, not counted') }}</td>
                <template v-else>
                  <td class="border-b border-border px-3 py-1.5 text-right font-mono tabular-nums">{{ m.idle ? '—' : volts(m.dropVolts, 2) }}</td>
                  <td class="border-b border-border px-3 py-1.5 text-right font-mono tabular-nums">{{ m.idle ? '—' : volts(m.volts) }}</td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </section>

    <section v-if="wires.length" class="p-3">
      <h3 class="mb-2 font-semibold">{{ L('En çok kaybettiren kablolar', 'Wires that lose the most') }}</h3>
      <p class="mb-2 max-w-prose text-xs text-muted-foreground">{{ L('Uzunluklar çizimden tahmin edilir. Robotta ölçtüğün uzunluğu yazarsan hesap onu kullanır.', 'Lengths are estimated from the drawing. Type the length you measured on the robot and the estimate uses that.') }}</p>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-left">
          <thead class="text-xs text-muted-foreground">
            <tr>
              <th class="border-b border-border py-2 pr-3 font-semibold">{{ L('Kablo', 'Wire') }}</th>
              <th class="border-b border-border px-3 py-2 font-semibold">AWG</th>
              <th class="border-b border-border px-3 py-2 font-semibold">{{ L(`Uzunluk (${units.group})`, `Length (${units.group})`) }}</th>
              <th class="border-b border-border px-3 py-2 text-right font-semibold">{{ L('Akım', 'Current') }}</th>
              <th class="border-b border-border px-3 py-2 text-right font-semibold">{{ L('Kayıp', 'Loss') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="w in wires" :key="w.id" class="hover:bg-accent/40">
              <td class="border-b border-border py-1.5 pr-3">
                <button type="button" class="text-left underline-offset-2 hover:underline" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', w.node)">{{ w.name }}</button>
              </td>
              <td class="border-b border-border px-3 py-1.5 font-mono tabular-nums">{{ w.awg }}</td>
              <td class="border-b border-border px-3 py-1.5">
                <ElfInput type="number" class="h-8 w-20" min="1" :placeholder="String(units.groupOf(w.mm))" :model-value="lengthOf(w.id)" :aria-label="L(`${w.name} uzunluğu (${units.group})`, `Length of ${w.name} (${units.group})`)" @change="onLength($event, w.id)" />
              </td>
              <td class="border-b border-border px-3 py-1.5 text-right font-mono tabular-nums">{{ num(w.amps, 0) }} A</td>
              <td class="border-b border-border px-3 py-1.5 text-right font-mono tabular-nums">{{ volts(w.drop, 2) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
