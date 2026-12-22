<script setup lang="ts">
import { catalog } from '../../shared/catalog'
import { vendorOf } from '../../shared/catalog/vendors'
import { ZONE_COLORS, nodesInZone } from '../../shared/project'
import type { ZoneColor } from '../../shared/project'
import { WIRE_AWGS, WIRE_COLORS } from '../../shared/wire'
import { wireInfo } from '../../shared/wireInfo'
import { FUSE_OPTIONS, suggestFuses as suggested } from '../../shared/engine/fuses'

const { project, selection, patchNode, patchWire, setSlot, deleteSelection, suggestFuses, renameZone, recolorZone, describeZone, recolorNote, setNoteText } = useProject()
const zone = computed(() => project.value.zones?.find(z => z.id === selection.value.zoneId))
const note = computed(() => project.value.notes?.find(n => n.id === selection.value.noteId))
const inZone = computed(() => (zone.value ? nodesInZone(project.value, zone.value.id) : []).map((id) => {
  const n = project.value.nodes.find(x => x.id === id)!
  return { id, text: n.label ?? catalog[n.device]?.shortName ?? catalog[n.device]?.name ?? n.device }
}))
const ZONE_NAMES: Record<ZoneColor, string> = { slate: 'Gri', blue: 'Mavi', green: 'Yeşil', amber: 'Sarı', red: 'Kırmızı', violet: 'Mor', orange: 'Turuncu', cyan: 'Turkuaz' }

const node = computed(() => project.value.nodes.find(n => n.id === selection.value.nodeId))
const def = computed(() => (node.value ? catalog[node.value.device] : undefined))
const wire = computed(() => project.value.wires.find(w => w.id === selection.value.wireId))
const info = computed(() => (wire.value ? wireInfo(project.value, wire.value.id) : undefined))
// A PDH has 24 slots: list the ones in use (fused or wired) unless the user asks for all of them.
const allSlots = ref(false)
const usedSlots = computed(() => {
  const n = node.value, d = def.value
  if (!n || !d?.slots) return []
  const wired = new Set(project.value.wires.flatMap(w => [w.from, w.to]).filter(r => r[0] === n.id).map(r => d.ports.find(p => p.id === r[1])?.group))
  return d.slots.filter(s => allSlots.value || n.slots?.[s.id] !== undefined || wired.has(s.group))
})
watch(() => selection.value.nodeId, () => { allSlots.value = false })
// Only offered while some wired channel of the project is still empty and a rating fits it.
const canSuggest = computed(() => !!def.value?.slots && suggested(project.value) !== project.value)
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
const onSlot = (slotId: string, v: unknown) => {
  if (node.value) setSlot(node.value.id, slotId, v === NONE ? undefined : Number(v))
}
</script>

<template>
  <div class="flex flex-col gap-3 text-sm">
    <template v-if="node && def">
      <div v-if="def.image" class="flex h-[120px] items-center justify-center bg-muted p-2">
        <img :src="def.image" :alt="def.name" class="size-full object-contain">
      </div>
      <div class="font-semibold">{{ def.name }}</div>
      <div class="text-xs text-muted-foreground">{{ vendorOf(def.id) }}</div>
      <p v-if="def.description" class="text-xs text-muted-foreground">{{ def.description }}</p>
      <div v-if="def.hint" class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">Nasıl bağlanır</div>
        <p class="text-xs">{{ def.hint }}</p>
      </div>
      <ElfField label="Etiket">
        <ElfFieldControl>
          <ElfInput :model-value="node.label ?? ''" maxlength="40" placeholder="Örn. Sol sürüş" @change="onLabel" />
        </ElfFieldControl>
      </ElfField>
      <ElfField v-if="hasCan" label="CAN ID (0–62)">
        <ElfFieldControl>
          <ElfInput type="number" min="0" max="62" step="1" :model-value="node.canId ?? ''" @change="onCanId" />
        </ElfFieldControl>
      </ElfField>
      <label v-if="def.canTermination === 'switch'" class="flex items-center gap-2">
        <ElfSwitch :model-value="node.termination ?? false" @update:model-value="patchNode(node.id, { termination: $event })" />
        CAN sonlandırma (120 Ω)
      </label>
      <div v-if="def.slots?.length" class="flex flex-col gap-2">
        <div class="text-xs font-semibold uppercase text-muted-foreground">Yuvalar</div>
        <p v-if="!usedSlots.length" class="text-xs text-muted-foreground">Kablolu kanal yok.</p>
        <ElfField
          v-for="s in usedSlots"
          :key="s.id"
          :label="`${s.id.toUpperCase()} · ${s.type === 'ato' ? 'Şalter' : 'Sigorta'}${s.switched ? ' · anahtarlı' : ''}`"
        >
          <ElfSelect :model-value="String(node.slots?.[s.id] ?? NONE)" @update:model-value="onSlot(s.id, $event)">
            <ElfFieldControl>
              <ElfSelectTrigger class="w-full" :aria-label="`${s.id} ${s.type === 'ato' ? 'şalter' : 'sigorta'}`"><ElfSelectValue /></ElfSelectTrigger>
            </ElfFieldControl>
            <ElfSelectContent>
              <ElfSelectItem :value="NONE">Yok</ElfSelectItem>
              <ElfSelectItem v-for="a in ampOptions(s.type, node.slots?.[s.id])" :key="a" :value="String(a)">{{ a }} A</ElfSelectItem>
            </ElfSelectContent>
          </ElfSelect>
        </ElfField>
        <ElfButton v-if="canSuggest" variant="outline" size="sm" class="self-start" title="Kablolu ve sigortası boş her kanala yüküne uygun sigortayı takar" @click="suggestFuses">Önerilen sigortaları tak</ElfButton>
        <ElfButton v-if="usedSlots.length < def.slots.length" variant="ghost" size="sm" class="self-start" @click="allSlots = true">Tüm yuvaları göster ({{ def.slots.length }})</ElfButton>
      </div>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">Parçayı sil</ElfButton>
    </template>

    <template v-else-if="wire">
      <div class="font-semibold">{{ info?.title ?? 'Kablo' }}</div>
      <div v-if="info" class="flex flex-col gap-1 text-xs">
        <div><span class="text-muted-foreground">Nereden:</span> {{ info.from }}</div>
        <div><span class="text-muted-foreground">Nereye:</span> {{ info.to }}</div>
        <div class="flex items-center gap-1.5">
          <span class="inline-block size-3 border border-border" :style="{ background: `var(--color-wire-${info.colorId})` }" />
          {{ info.awg }} AWG · {{ info.colorName }}
        </div>
        <div v-if="info.fuse"><span class="text-muted-foreground">Koruma:</span> {{ info.fuse }}</div>
      </div>
      <ElfField label="Kalınlık (AWG)">
        <ElfSelect :model-value="String(wire.awg)" @update:model-value="patchWire(wire.id, { awg: Number($event) })">
          <ElfFieldControl>
            <ElfSelectTrigger class="w-full" aria-label="AWG"><ElfSelectValue /></ElfSelectTrigger>
          </ElfFieldControl>
          <ElfSelectContent>
            <ElfSelectItem v-for="a in awgOptions(wire.awg)" :key="a" :value="String(a)">{{ a }} AWG</ElfSelectItem>
          </ElfSelectContent>
        </ElfSelect>
      </ElfField>
      <p v-if="info?.fixedColor" class="text-xs text-muted-foreground">Ethernet kablosunun rengi sabittir (turkuaz).</p>
      <ElfField v-else label="Renk">
        <ElfSelect :model-value="wire.color" @update:model-value="patchWire(wire.id, { color: String($event) })">
          <ElfFieldControl>
            <ElfSelectTrigger class="w-full" aria-label="Renk"><ElfSelectValue /></ElfSelectTrigger>
          </ElfFieldControl>
          <ElfSelectContent>
            <ElfSelectItem v-for="c in WIRE_COLORS" :key="c.id" :value="c.id">
              <span class="mr-2 inline-block size-3 border border-border align-middle" :style="{ background: `var(--color-wire-${c.id})` }" />{{ c.name }}
            </ElfSelectItem>
          </ElfSelectContent>
        </ElfSelect>
      </ElfField>
      <ElfButton v-if="wire.waypoints.length" variant="outline" size="sm" class="self-start" @click="patchWire(wire.id, { waypoints: [] })">Rotayı sıfırla</ElfButton>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">Sil</ElfButton>
    </template>

    <template v-else-if="zone">
      <div class="font-semibold">Alan</div>
      <ElfField label="Ad">
        <ElfFieldControl>
          <ElfInput :model-value="zone.name" maxlength="40" @change="renameZone(zone.id, ($event.target as HTMLInputElement).value)" />
        </ElfFieldControl>
      </ElfField>
      <div class="flex flex-col gap-1">
        <span class="text-sm">Renk</span>
        <div class="flex gap-1">
          <button
            v-for="c in ZONE_COLORS"
            :key="c"
            type="button"
            class="size-6 border-2"
            :class="(zone.color ?? 'slate') === c ? 'border-foreground' : 'border-transparent'"
            :style="{ background: `var(--color-zone-${c})` }"
            :aria-label="ZONE_NAMES[c]"
            :title="ZONE_NAMES[c]"
            @click="recolorZone(zone.id, c)"
          />
        </div>
      </div>
      <ElfField label="Açıklama">
        <ElfFieldControl>
          <ElfInput :model-value="zone.description ?? ''" maxlength="120" placeholder="Örn. İki flywheel, bir hood" @change="describeZone(zone.id, ($event.target as HTMLInputElement).value)" />
        </ElfFieldControl>
      </ElfField>
      <div class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">İçindeki parçalar ({{ inZone.length }})</div>
        <ul v-if="inZone.length" class="flex flex-col gap-0.5 text-xs">
          <li v-for="x in inZone" :key="x.id" class="truncate border border-border px-1.5 py-0.5">{{ x.text }}</li>
        </ul>
        <p v-else class="text-xs text-muted-foreground">Bu alanda henüz parça yok.</p>
      </div>
      <p class="text-xs text-muted-foreground">Alanı adından ya da kenarından sürükleyerek taşıyın; içindeki parçalar ve notlar da taşınır. Kenar ve köşelerden boyutlandırın. Silmek yalnızca alanı kaldırır.</p>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">Alanı sil</ElfButton>
    </template>

    <template v-else-if="note">
      <div class="font-semibold">Not</div>
      <ElfField label="Metin">
        <ElfFieldControl>
          <textarea
            :value="note.text"
            maxlength="500"
            rows="5"
            class="w-full resize-y border border-input bg-transparent px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Not metni"
            @change="setNoteText(note.id, ($event.target as HTMLTextAreaElement).value)"
          />
        </ElfFieldControl>
      </ElfField>
      <div class="flex flex-col gap-1">
        <span class="text-sm">Renk</span>
        <div class="flex gap-1">
          <button
            v-for="c in ZONE_COLORS"
            :key="c"
            type="button"
            class="size-6 border-2"
            :class="(note.color ?? 'amber') === c ? 'border-foreground' : 'border-transparent'"
            :style="{ background: `var(--color-zone-${c})` }"
            :aria-label="ZONE_NAMES[c]"
            :title="ZONE_NAMES[c]"
            @click="recolorNote(note.id, c)"
          />
        </div>
      </div>
      <p class="text-xs text-muted-foreground">Çift tıklayarak tuvalde yazın, sürükleyerek taşıyın, sağ alt köşeden boyutlandırın.</p>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">Notu sil</ElfButton>
    </template>

    <template v-else>
      <div>
        <div class="text-xs text-muted-foreground">Proje</div>
        <div class="font-semibold">{{ project.name }}</div>
      </div>
      <p class="text-xs text-muted-foreground">Ayrıntılarını düzenlemek için bir parça, kablo, alan ya da not seçin.</p>
    </template>
  </div>
</template>
