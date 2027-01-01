<script setup lang="ts">
import { busColors, wireColorChoices } from '../../shared/canBus'
import { catalog, shortOf } from '../../shared/catalog'
import { connected } from '../../shared/connected'
import type { SlotDef } from '../../shared/catalog'
import { vendorOf } from '../../shared/catalog/vendors'
import { DEFAULT_LEDS, DEFAULT_SOLENOID_VOLTS, MAX_LEDS, SOLENOID_VOLTS, ZONE_COLORS, nodesInZone } from '../../shared/project'
import type { ProjectNode, SolenoidVolts } from '../../shared/project'
import { freeMxpHost, isMxpBoard, mxpHost } from '../../shared/mxp'
import { WIRE_AWGS } from '../../shared/wire'
import { wireInfo } from '../../shared/wireInfo'
import { FUSE_OPTIONS } from '../../shared/engine/fuses'
import { LED_AMPS } from '../../shared/engine/rules/power'
import { pairOf, spliceDevice, spliceName, spliceRefusal } from '../../shared/splice'

const emit = defineEmits<{ splice: [wireId: string, pair: boolean] }>()
const { touch } = useDevice()

const { project, selection, mountNode, patchNode, patchWire, setSlot, deleteSelection, suggestFuses, renameZone, recolorZone, describeZone, recolorNote, setNoteText, setVirtual, align, distribute, copySelection, duplicate, isolateSelection } = useProject()
const group = computed(() => (selection.value.nodeIds || selection.value.noteIds ? { nodes: selection.value.nodeIds?.length ?? 0, notes: selection.value.noteIds?.length ?? 0 } : undefined))
const ALIGN = computed(() => [
  ['left', L('Sol', 'Left')], ['hcenter', L('Yatay orta', 'Centre H')], ['right', L('Sağ', 'Right')],
  ['top', L('Üst', 'Top')], ['vcenter', L('Dikey orta', 'Middle V')], ['bottom', L('Alt', 'Bottom')],
] as const)
const zone = computed(() => project.value.zones?.find(z => z.id === selection.value.zoneId))
const note = computed(() => project.value.notes?.find(n => n.id === selection.value.noteId))
const inZone = computed(() => (zone.value ? nodesInZone(project.value, zone.value.id) : []).map((id) => {
  const n = project.value.nodes.find(x => x.id === id)!
  return { id, text: n.label ?? shortOf(catalog[n.device]) ?? n.device }
}))

// Moving the part changes only x and y, which the inspector does not show: keep the old object so it does not re-render.
const node = computed<ProjectNode | undefined>((old) => {
  const n = project.value.nodes.find(x => x.id === selection.value.nodeId)
  const same = old && n && (Object.keys({ ...old, ...n }) as (keyof ProjectNode)[]).every(k => k === 'x' || k === 'y' || old[k] === n[k])
  return same ? old : n
})
const def = computed(() => (node.value ? catalog[node.value.device] : undefined))
// The parts wired to this one, through splice connectors (which are wiring, so not listed).
const linked = computed(() => {
  const id = node.value?.id
  return id ? [...connected(project.value, id).nodes].flatMap((i) => {
    const n = project.value.nodes.find(x => x.id === i)!
    return catalog[n.device]?.role === 'junction' ? [] : [{ id: i, text: n.label ?? shortOf(catalog[n.device]) ?? n.device }]
  }) : []
})
// A navX2: the roboRIO it is plugged onto, or one it could go onto. Read from the project, as `node` may hold an old position.
const mxp = computed(() => {
  const n = project.value.nodes.find(x => x.id === selection.value.nodeId)
  if (!n || !isMxpBoard(n)) return undefined
  const on = mxpHost(project.value, n.id), h = on ?? freeMxpHost(project.value, n)
  return { on: !!on, host: h && (h.label ?? 'roboRIO') }
})
const wire = computed(() => project.value.wires.find(w => w.id === selection.value.wireId))
// "Ek yap" in the wire inspector: what a splice would use, or why it cannot be made.
const splicing = computed(() => {
  const w = wire.value
  if (!w) return undefined
  const dev = spliceDevice(project.value, w), mate = pairOf(project.value, w)
  return { why: spliceRefusal(project.value, w.id, uiLang.value), name: dev ? spliceName(dev) : '', pair: !!mate && !spliceRefusal(project.value, mate.id) }
})
const info = computed(() => (wire.value ? wireInfo(project.value, wire.value.id, true, uiLang.value) : undefined))
// A CAN H wire on a bus: its colour is the bus's, so picking one recolours them all.
const bus = computed(() => (wire.value ? busColors(project.value).find(b => b.wireIds.includes(wire.value!.id)) : undefined))
// A PDH has 24 slots: list the ones in use (fused or wired) unless the user asks for all of them.
const allSlots = ref(false)
const wiredGroups = computed(() => {
  const n = node.value, d = def.value
  return new Set(n && d ? project.value.wires.flatMap(w => [w.from, w.to]).filter(r => r[0] === n.id).map(r => d.ports.find(p => p.id === r[1])?.group) : [])
})
const usedSlots = computed((old?: SlotDef[]) => {
  const n = node.value, d = def.value
  const v = !n || !d?.slots ? [] : d.slots.filter(s => allSlots.value || n.slots?.[s.id] !== undefined || wiredGroups.value.has(s.group))
  return old && old.length === v.length && old.every((s, i) => s === v[i]) ? old : v
})
const openSlot = ref<string>()
// The list closes before it reports the picked value: unmount it a task later so the pick still lands.
const closeSlot = () => setTimeout(() => { openSlot.value = undefined })
watch(() => selection.value.nodeId, () => { allSlots.value = false; openSlot.value = undefined })
// Offered while one of this part's wired channels has no fuse (cheap to see; tracing the whole project on every edit is not).
const canSuggest = computed(() => !!def.value?.slots?.some(s => wiredGroups.value.has(s.group) && node.value?.slots?.[s.id] === undefined))
const hasCan = computed(() => def.value?.ports.some(p => p.kind === 'can_h' || p.kind === 'can_l') ?? false)

const OPTIONS = FUSE_OPTIONS
const NONE = 'none'

/** Offered amps plus the installed value when it is not in the list (e.g. from an imported file). */
const ampOptions = (type: 'ato' | 'atm', current?: number) =>
  current === undefined || (OPTIONS[type] as readonly number[]).includes(current) ? OPTIONS[type] : [...OPTIONS[type], current].sort((a, b) => a - b)

/** Offered gauges plus the wire's own when it is not in the list (e.g. from an imported file). */
const awgOptions = (current: number) => (WIRE_AWGS as readonly number[]).includes(current) ? WIRE_AWGS : [...WIRE_AWGS, current].sort((a, b) => a - b)

const onLabel = (e: Event) => {
  const n = node.value
  if (!n) return
  const v = (e.target as HTMLInputElement).value.trim()
  patchNode(n.id, { label: v || undefined })
}
const onCanId = (e: Event) => {
  const nd = node.value
  if (!nd) return
  const el = e.target as HTMLInputElement
  const v = el.value.trim()
  if (v === '') return patchNode(nd.id, { canId: undefined })
  const n = Number(v)
  if (Number.isInteger(n) && n >= 0 && n <= 62) patchNode(nd.id, { canId: n })
  else el.value = String(nd.canId ?? '')
}
const ledAmps = computed(() => ((node.value?.leds ?? DEFAULT_LEDS) * LED_AMPS).toFixed(1))
const onLeds = (e: Event) => {
  const nd = node.value
  if (!nd) return
  const el = e.target as HTMLInputElement
  const n = Number(el.value)
  if (el.value.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_LEDS) patchNode(nd.id, { leds: n })
  else el.value = String(nd.leds ?? DEFAULT_LEDS)
}
const onSlot = (slotId: string, v: unknown) => {
  if (node.value) setSlot(node.value.id, slotId, v === NONE ? undefined : Number(v))
}
const groupCounts = (g: { nodes: number; notes: number }) =>
  [g.nodes && `${g.nodes} ${L('parça', 'parts')}`, g.notes && `${g.notes} ${L('not', 'notes')}`].filter(Boolean).join(', ')
</script>

<template>
  <div class="flex flex-col gap-3 text-sm">
    <template v-if="node && def">
      <div v-if="def.image" class="flex h-[120px] items-center justify-center bg-muted p-2">
        <img :src="def.image" :alt="def.name" class="size-full object-contain">
      </div>
      <div class="font-semibold">{{ def.name }}</div>
      <div class="text-xs text-muted-foreground">{{ vendorOf(def.id) }}</div>
      <p v-if="def.description" class="text-xs text-muted-foreground">{{ L(def.description, def.descriptionEn ?? def.description) }}</p>
      <div v-if="def.hint" class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Nasıl bağlanır', 'How to wire it') }}</div>
        <p class="text-xs">{{ L(def.hint, def.hintEn ?? def.hint) }}</p>
      </div>
      <p v-if="mxp?.on" class="border border-primary px-2 py-1.5 text-xs">{{ L(`${mxp.host} MXP portuna takılı. Çıkarmak için dışına sürükle.`, `Plugged into the MXP port of ${mxp.host}. Drag it off to unplug it.`) }}</p>
      <ElfButton v-else-if="mxp?.host" size="sm" class="self-start" @click="mountNode(node.id)">{{ L(`${mxp.host} üstüne tak`, `Plug onto ${mxp.host}`) }}</ElfButton>
      <ElfField :label="L('Etiket', 'Label')">
        <ElfFieldControl>
          <ElfInput :model-value="node.label ?? ''" maxlength="40" :placeholder="L('Örn. Sol sürüş', 'e.g. Left drive')" @change="onLabel" />
        </ElfFieldControl>
      </ElfField>
      <ElfField v-if="hasCan" label="CAN ID (0–62)">
        <ElfFieldControl>
          <ElfInput type="number" min="0" max="62" step="1" :model-value="node.canId ?? ''" @change="onCanId" />
        </ElfFieldControl>
      </ElfField>
      <ElfField v-if="def.id === 'led_strip'" :label="L('LED sayısı', 'Number of LEDs')">
        <ElfFieldControl>
          <ElfInput type="number" min="1" :max="MAX_LEDS" step="1" :model-value="node.leds ?? DEFAULT_LEDS" @change="onLeds" />
        </ElfFieldControl>
        <p class="text-xs text-muted-foreground">{{ L(`Tam beyazda yaklaşık ${ledAmps} A`, `About ${ledAmps} A at full white`) }}</p>
      </ElfField>
      <ElfField v-if="def.role === 'pneumatics' || def.role === 'solenoid'" :label="def.role === 'pneumatics' ? L('Solenoid gerilimi (jumper/anahtar)', 'Solenoid voltage (jumper/switch)') : L('Bobin gerilimi', 'Coil voltage')">
        <ElfSelect :model-value="String(node.volts ?? DEFAULT_SOLENOID_VOLTS)" @update:model-value="patchNode(node.id, { volts: Number($event) as SolenoidVolts })">
          <ElfFieldControl>
            <ElfSelectTrigger class="w-full" :aria-label="L('Solenoid gerilimi', 'Solenoid voltage')"><ElfSelectValue /></ElfSelectTrigger>
          </ElfFieldControl>
          <ElfSelectContent>
            <ElfSelectItem v-for="v in SOLENOID_VOLTS" :key="v" :value="String(v)">{{ v }} V</ElfSelectItem>
          </ElfSelectContent>
        </ElfSelect>
      </ElfField>
      <label v-if="def.canTermination === 'switch'" class="flex items-center gap-2">
        <ElfSwitch :model-value="node.termination ?? false" @update:model-value="patchNode(node.id, { termination: $event })" />
        {{ L('CAN sonlandırma (120 Ω)', 'CAN bus termination (120 Ω)') }}
      </label>
      <div v-if="def.slots?.length" class="flex flex-col gap-2">
        <div class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Yuvalar', 'Slots') }}</div>
        <p v-if="!usedSlots.length" class="text-xs text-muted-foreground">{{ L('Kablolu kanal yok.', 'No wired channel.') }}</p>
        <!-- A row per slot; its dropdown mounts only when opened (a PDH lists up to 24 and mounting them all took ~200 ms). -->
        <div v-for="s in usedSlots" :key="s.id" class="flex flex-col gap-1">
          <span class="text-sm">{{ s.id.toUpperCase() }} · {{ s.type === 'ato' ? L('Şalter', 'Breaker') : L('Sigorta', 'Fuse') }}{{ s.switched ? L(' · anahtarlı', ' · switched') : '' }}</span>
          <ElfSelect
            v-if="openSlot === s.id"
            :model-value="String(node.slots?.[s.id] ?? NONE)"
            :default-open="true"
            @update:model-value="onSlot(s.id, $event)"
            @update:open="!$event && closeSlot()"
          >
            <ElfSelectTrigger class="w-full" :aria-label="`${s.id} ${s.type === 'ato' ? L('şalter', 'breaker') : L('sigorta', 'fuse')}`"><ElfSelectValue /></ElfSelectTrigger>
            <ElfSelectContent>
              <ElfSelectItem :value="NONE">{{ L('Yok', 'None') }}</ElfSelectItem>
              <ElfSelectItem v-for="a in ampOptions(s.type, node.slots?.[s.id])" :key="a" :value="String(a)">{{ a }} A</ElfSelectItem>
            </ElfSelectContent>
          </ElfSelect>
          <button
            v-else
            type="button"
            class="flex h-9 w-full items-center justify-between border border-input bg-transparent px-3 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            :aria-label="`${s.id} ${s.type === 'ato' ? L('şalter', 'breaker') : L('sigorta', 'fuse')}: ${node.slots?.[s.id] ? `${node.slots[s.id]} A` : L('yok', 'none')}`"
            @click="openSlot = s.id"
          >
            <span :class="node.slots?.[s.id] ? '' : 'text-muted-foreground'">{{ node.slots?.[s.id] ? `${node.slots[s.id]} A` : L('Yok', 'None') }}</span>
            <span aria-hidden="true" class="text-muted-foreground">▾</span>
          </button>
        </div>
        <ElfButton v-if="canSuggest" variant="outline" size="sm" class="self-start" :title="L('Kablolu ve sigortası boş her kanala yüküne uygun sigortayı takar', 'Puts a suitable fuse in every wired channel that has none')" @click="suggestFuses">{{ L('Önerilen sigortaları tak', 'Fit suggested fuses') }}</ElfButton>
        <ElfButton v-if="usedSlots.length < def.slots.length" variant="ghost" size="sm" class="self-start" @click="allSlots = true">{{ L('Tüm yuvaları göster', 'Show all slots') }} ({{ def.slots.length }})</ElfButton>
      </div>
      <p v-if="linked.length" class="text-xs text-muted-foreground">
        {{ L('Bağlı parçalar:', 'Connected to:') }}
        <template v-for="(c, i) in linked" :key="c.id">
          <button type="button" class="text-foreground underline underline-offset-2 hover:text-primary" @click="selection = { nodeId: c.id }">{{ c.text }}</button>{{ i < linked.length - 1 ? ', ' : '' }}
        </template>
      </p>
      <ElfButton variant="outline" size="sm" class="self-start" title="I" @click="isolateSelection()">{{ L('İzole et', 'Isolate') }}</ElfButton>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">{{ L('Parçayı sil', 'Delete part') }}</ElfButton>
    </template>

    <template v-else-if="wire">
      <div class="font-semibold">{{ info?.title ?? L('Kablo', 'Wire') }}</div>
      <div v-if="info" class="flex flex-col gap-1 text-xs">
        <div><span class="text-muted-foreground">{{ L('Nereden:', 'From:') }}</span> {{ info.from }}</div>
        <div><span class="text-muted-foreground">{{ L('Nereye:', 'To:') }}</span> {{ info.to }}</div>
        <div class="flex items-center gap-1.5">
          <span class="inline-block size-3 border border-border" :style="{ background: `var(--color-wire-${info.colorId})` }" />
          {{ info.awg }} AWG · {{ info.colorName }}
        </div>
        <div v-if="info.fuse"><span class="text-muted-foreground">{{ L('Koruma:', 'Protection:') }}</span> {{ info.fuse }}</div>
      </div>
      <ElfField :label="L('Kalınlık (AWG)', 'Gauge (AWG)')">
        <ElfSelect :model-value="String(wire.awg)" @update:model-value="patchWire(wire.id, { awg: Number($event) })">
          <ElfFieldControl>
            <ElfSelectTrigger class="w-full" aria-label="AWG"><ElfSelectValue /></ElfSelectTrigger>
          </ElfFieldControl>
          <ElfSelectContent>
            <ElfSelectItem v-for="a in awgOptions(wire.awg)" :key="a" :value="String(a)">{{ a }} AWG</ElfSelectItem>
          </ElfSelectContent>
        </ElfSelect>
      </ElfField>
      <p v-if="info?.fixedColor" class="text-xs text-muted-foreground">{{ L('Ethernet kablosunun rengi sabittir (turkuaz).', 'The colour of an Ethernet cable is fixed (teal).') }}</p>
      <ElfField v-else :label="L('Renk', 'Colour')">
        <ElfSelect :model-value="wire.color" @update:model-value="patchWire(wire.id, { color: String($event) })">
          <ElfFieldControl>
            <ElfSelectTrigger class="w-full" :aria-label="L('Renk', 'Colour')"><ElfSelectValue /></ElfSelectTrigger>
          </ElfFieldControl>
          <ElfSelectContent>
            <ElfSelectItem v-for="c in wireColorChoices(project, wire.id)" :key="c.id" :value="c.id">
              <span class="mr-2 inline-block size-3 border border-border align-middle" :style="{ background: `var(--color-wire-${c.id})` }" />{{ L(c.name, c.en) }}
            </ElfSelectItem>
          </ElfSelectContent>
        </ElfSelect>
        <p v-if="bus" class="text-xs text-muted-foreground">{{ L(`${bus.name} hattının rengi: bu hattaki bütün CAN H kabloları birlikte değişir. Her hat kendi rengini otomatik alır; CAN L yeşil kalır.`, `The colour of the ${bus.name} bus: every CAN H wire on it changes together. Each bus gets its own colour automatically; CAN L stays green.`) }}</p>
      </ElfField>
      <div class="flex flex-col gap-1">
        <label class="flex items-center gap-2">
          <ElfCheckbox :model-value="!!wire.virtual" @update:model-value="setVirtual([wire.id], $event === true)" />
          {{ L('Sanal kablo', 'Virtual wire') }}
        </label>
        <p class="text-xs text-muted-foreground">{{ L('Tuvalde yol çizilmez; iki uçta karşı ucu söyleyen birer etiket durur. Elektriksel olarak aynı kablodur.', 'No path is drawn; each end gets a tag naming the other end. Electrically it is the same wire.') }}</p>
      </div>
      <ElfButton v-if="!wire.virtual && wire.waypoints.length" variant="outline" size="sm" class="self-start" @click="patchWire(wire.id, { waypoints: [] })">{{ L('Rotayı sıfırla', 'Reset route') }}</ElfButton>
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap gap-2">
          <ElfButton variant="outline" size="sm" :disabled="!!splicing?.why" :title="splicing?.why ?? L(`Kabloyu ortasından kesip ${splicing?.name} takar; üçüncü giriş dal için boş kalır`, `Cuts the wire in the middle and adds a ${splicing?.name}; the third port stays free for a branch`)" @click="emit('splice', wire.id, false)">{{ L('Ek yap', 'Splice') }}</ElfButton>
          <ElfButton v-if="splicing?.pair" variant="outline" size="sm" :title="L('Çiftin iki kablosuna da ek yapar', 'Splices both wires of the pair')" @click="emit('splice', wire.id, true)">{{ L('Çifte ek yap', 'Splice the pair') }}</ElfButton>
        </div>
        <p v-if="splicing?.why" class="text-xs text-muted-foreground">{{ L('Ek yapılamaz:', 'Cannot splice:') }} {{ splicing.why }}</p>
      </div>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">{{ L('Sil', 'Delete') }}</ElfButton>
    </template>

    <template v-else-if="zone">
      <div class="font-semibold">{{ L('Alan', 'Zone') }}</div>
      <ElfField :label="L('Ad', 'Name')">
        <ElfFieldControl>
          <ElfInput :model-value="zone.name" maxlength="40" @change="renameZone(zone.id, ($event.target as HTMLInputElement).value)" />
        </ElfFieldControl>
      </ElfField>
      <div class="flex flex-col gap-1">
        <span class="text-sm">{{ L('Renk', 'Colour') }}</span>
        <div class="flex gap-1">
          <button
            v-for="c in ZONE_COLORS"
            :key="c"
            type="button"
            class="size-6 border-2"
            :class="(zone.color ?? 'slate') === c ? 'border-foreground' : 'border-transparent'"
            :style="{ background: `var(--color-zone-${c})` }"
            :aria-label="zoneName(c)"
            :title="zoneName(c)"
            @click="recolorZone(zone.id, c)"
          />
        </div>
      </div>
      <ElfField :label="L('Açıklama', 'Description')">
        <ElfFieldControl>
          <ElfInput :model-value="zone.description ?? ''" maxlength="120" :placeholder="L('Örn. İki flywheel, bir hood', 'e.g. Two flywheels, one hood')" @change="describeZone(zone.id, ($event.target as HTMLInputElement).value)" />
        </ElfFieldControl>
      </ElfField>
      <div class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">{{ L('İçindeki parçalar', 'Parts inside') }} ({{ inZone.length }})</div>
        <ul v-if="inZone.length" class="flex flex-col gap-0.5 text-xs">
          <li v-for="x in inZone" :key="x.id" class="truncate border border-border px-1.5 py-0.5">{{ x.text }}</li>
        </ul>
        <p v-else class="text-xs text-muted-foreground">{{ L('Bu alanda henüz parça yok.', 'No parts in this zone yet.') }}</p>
      </div>
      <p class="text-xs text-muted-foreground">{{ L('Alanı adından ya da kenarından sürükleyerek taşı; içindeki parçalar ve notlar da taşınır. Kenar ve köşelerden boyutlandır. Silmek yalnızca alanı kaldırır.', 'Drag the zone by its name or edge; the parts and notes inside move with it. Resize from edges and corners. Deleting removes only the zone.') }}</p>
      <ElfButton variant="outline" size="sm" class="self-start" title="I" :disabled="!inZone.length" @click="isolateSelection()">{{ L('İzole et', 'Isolate') }}</ElfButton>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">{{ L('Alanı sil', 'Delete zone') }}</ElfButton>
    </template>

    <template v-else-if="note">
      <div class="font-semibold">{{ L('Not', 'Note') }}</div>
      <ElfField :label="L('Metin', 'Text')">
        <ElfFieldControl>
          <textarea
            :value="note.text"
            maxlength="500"
            rows="5"
            class="w-full resize-y border border-input bg-transparent px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            :aria-label="L('Not metni', 'Note text')"
            @change="setNoteText(note.id, ($event.target as HTMLTextAreaElement).value)"
          />
        </ElfFieldControl>
      </ElfField>
      <div class="flex flex-col gap-1">
        <span class="text-sm">{{ L('Renk', 'Colour') }}</span>
        <div class="flex gap-1">
          <button
            v-for="c in ZONE_COLORS"
            :key="c"
            type="button"
            class="size-6 border-2"
            :class="(note.color ?? 'amber') === c ? 'border-foreground' : 'border-transparent'"
            :style="{ background: `var(--color-zone-${c})` }"
            :aria-label="zoneName(c)"
            :title="zoneName(c)"
            @click="recolorNote(note.id, c)"
          />
        </div>
      </div>
      <p class="text-xs text-muted-foreground">{{ touch ? L('Çift dokunarak tuvalde yaz, sürükleyerek taşı, sağ alt köşeden boyutlandır.', 'Double-tap to write on the canvas, drag to move, resize from the bottom right corner.') : L('Çift tıklayarak tuvalde yaz, sürükleyerek taşı, sağ alt köşeden boyutlandır.', 'Double-click to write on the canvas, drag to move, resize from the bottom right corner.') }}</p>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">{{ L('Notu sil', 'Delete note') }}</ElfButton>
    </template>

    <template v-else-if="group">
      <div class="font-semibold">{{ groupCounts(group) }} {{ L('seçili', 'selected') }}</div>
      <p class="text-xs text-muted-foreground">{{ L('Seçili bir parçayı sürükleyince hepsi birlikte taşınır; aralarındaki kablolar da gelir.', 'Drag any selected part to move them all, wires between them included.') }}{{ touch ? '' : L(' Oklarla bir kare kaydır.', ' Arrow keys nudge by one square.') }}</p>
      <div class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Hizala', 'Align') }}</div>
        <div class="grid grid-cols-3 gap-1">
          <ElfButton v-for="[m, t] in ALIGN" :key="m" variant="outline" size="sm" @click="align(m)">{{ t }}</ElfButton>
        </div>
      </div>
      <div class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Dağıt', 'Distribute') }}</div>
        <div class="grid grid-cols-2 gap-1">
          <ElfButton variant="outline" size="sm" :disabled="group.nodes + group.notes < 3" :title="L('Aralıkları eşitle (en az 3 öğe)', 'Equalise spacing (3 items or more)')" @click="distribute('x')">{{ L('Yatay', 'Horizontal') }}</ElfButton>
          <ElfButton variant="outline" size="sm" :disabled="group.nodes + group.notes < 3" :title="L('Aralıkları eşitle (en az 3 öğe)', 'Equalise spacing (3 items or more)')" @click="distribute('y')">{{ L('Dikey', 'Vertical') }}</ElfButton>
        </div>
      </div>
      <div class="flex flex-wrap gap-1">
        <ElfButton variant="outline" size="sm" v-if="group.nodes" title="I" @click="isolateSelection()">{{ L('İzole et', 'Isolate') }}</ElfButton>
        <ElfButton variant="outline" size="sm" title="Ctrl+C" @click="copySelection()">{{ L('Kopyala', 'Copy') }}</ElfButton>
        <ElfButton variant="outline" size="sm" title="Ctrl+D" @click="duplicate">{{ L('Çoğalt', 'Duplicate') }}</ElfButton>
        <ElfButton variant="destructive" size="sm" title="Delete" @click="deleteSelection">{{ L('Sil', 'Delete') }}</ElfButton>
      </div>
    </template>

    <template v-else>
      <div>
        <div class="text-xs text-muted-foreground">{{ L('Proje', 'Project') }}</div>
        <div class="font-semibold">{{ project.name }}</div>
      </div>
      <p class="text-xs text-muted-foreground">{{ touch ? L('Ayrıntılarını düzenlemek için bir parçaya, kabloya, alana ya da nota dokun. Birden çok parça için soldaki "Çoklu"yu aç.', 'Tap a part, wire, zone or note to edit it. For several parts turn on “Multi” on the left.') : L('Ayrıntılarını düzenlemek için bir parça, kablo, alan ya da not seç. Birden çok parça için Shift ile tıkla ya da boş yerde Shift ile sürükle.', 'Select a part, wire, zone or note to edit it. For several parts Shift+click, or Shift+drag on empty canvas.') }}</p>
    </template>
  </div>
</template>
