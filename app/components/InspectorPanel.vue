<script setup lang="ts">
import { catalog, shortOf } from '../../shared/catalog'
import type { SlotDef } from '../../shared/catalog'
import { vendorOf } from '../../shared/catalog/vendors'
import { ZONE_COLORS, nodesInZone } from '../../shared/project'
import type { ProjectNode } from '../../shared/project'
import { WIRE_AWGS, WIRE_COLORS } from '../../shared/wire'
import { wireInfo } from '../../shared/wireInfo'
import { FUSE_OPTIONS } from '../../shared/engine/fuses'
import { pairOf, spliceDevice, spliceName, spliceRefusal } from '../../shared/splice'

const emit = defineEmits<{ splice: [wireId: string, pair: boolean] }>()

const { project, selection, patchNode, patchWire, setSlot, deleteSelection, suggestFuses, renameZone, recolorZone, describeZone, recolorNote, setNoteText, align, distribute, copySelection, duplicate } = useProject()
const group = computed(() => (selection.value.nodeIds || selection.value.noteIds ? { nodes: selection.value.nodeIds?.length ?? 0, notes: selection.value.noteIds?.length ?? 0 } : undefined))
const ALIGN = [
  ['left', 'Sol'], ['hcenter', 'Yatay orta'], ['right', 'Sağ'], ['top', 'Üst'], ['vcenter', 'Dikey orta'], ['bottom', 'Alt'],
] as const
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
const wire = computed(() => project.value.wires.find(w => w.id === selection.value.wireId))
// "Ek yap" in the wire inspector: what a splice would use, or why it cannot be made.
const splicing = computed(() => {
  const w = wire.value
  if (!w) return undefined
  const dev = spliceDevice(project.value, w), mate = pairOf(project.value, w)
  return { why: spliceRefusal(project.value, w.id), name: dev ? spliceName(dev) : '', pair: !!mate && !spliceRefusal(project.value, mate.id) }
})
const info = computed(() => (wire.value ? wireInfo(project.value, wire.value.id) : undefined))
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
        <!-- A row per slot; its dropdown mounts only when opened (a PDH lists up to 24 and mounting them all took ~200 ms). -->
        <div v-for="s in usedSlots" :key="s.id" class="flex flex-col gap-1">
          <span class="text-sm">{{ s.id.toUpperCase() }} · {{ s.type === 'ato' ? 'Şalter' : 'Sigorta' }}{{ s.switched ? ' · anahtarlı' : '' }}</span>
          <ElfSelect
            v-if="openSlot === s.id"
            :model-value="String(node.slots?.[s.id] ?? NONE)"
            :default-open="true"
            @update:model-value="onSlot(s.id, $event)"
            @update:open="!$event && closeSlot()"
          >
            <ElfSelectTrigger class="w-full" :aria-label="`${s.id} ${s.type === 'ato' ? 'şalter' : 'sigorta'}`"><ElfSelectValue /></ElfSelectTrigger>
            <ElfSelectContent>
              <ElfSelectItem :value="NONE">Yok</ElfSelectItem>
              <ElfSelectItem v-for="a in ampOptions(s.type, node.slots?.[s.id])" :key="a" :value="String(a)">{{ a }} A</ElfSelectItem>
            </ElfSelectContent>
          </ElfSelect>
          <button
            v-else
            type="button"
            class="flex h-9 w-full items-center justify-between border border-input bg-transparent px-3 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            :aria-label="`${s.id} ${s.type === 'ato' ? 'şalter' : 'sigorta'}: ${node.slots?.[s.id] ? `${node.slots[s.id]} A` : 'yok'}`"
            @click="openSlot = s.id"
          >
            <span :class="node.slots?.[s.id] ? '' : 'text-muted-foreground'">{{ node.slots?.[s.id] ? `${node.slots[s.id]} A` : 'Yok' }}</span>
            <span aria-hidden="true" class="text-muted-foreground">▾</span>
          </button>
        </div>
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
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap gap-2">
          <ElfButton variant="outline" size="sm" :disabled="!!splicing?.why" :title="splicing?.why ?? `Kabloyu ortasından kesip ${splicing?.name} takar; üçüncü giriş dal için boş kalır`" @click="emit('splice', wire.id, false)">Ek yap</ElfButton>
          <ElfButton v-if="splicing?.pair" variant="outline" size="sm" title="Çiftin iki kablosuna da ek yapar" @click="emit('splice', wire.id, true)">Çifte ek yap</ElfButton>
        </div>
        <p v-if="splicing?.why" class="text-xs text-muted-foreground">Ek yapılamaz: {{ splicing.why }}</p>
      </div>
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
      <p class="text-xs text-muted-foreground">Alanı adından ya da kenarından sürükleyerek taşı; içindeki parçalar ve notlar da taşınır. Kenar ve köşelerden boyutlandır. Silmek yalnızca alanı kaldırır.</p>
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
      <p class="text-xs text-muted-foreground">Çift tıklayarak tuvalde yaz, sürükleyerek taşı, sağ alt köşeden boyutlandır.</p>
      <ElfButton variant="destructive" size="sm" class="self-start" @click="deleteSelection">Notu sil</ElfButton>
    </template>

    <template v-else-if="group">
      <div class="font-semibold">{{ [group.nodes && `${group.nodes} parça`, group.notes && `${group.notes} not`].filter(Boolean).join(', ') }} seçili</div>
      <p class="text-xs text-muted-foreground">Seçili bir parçayı sürükleyince hepsi birlikte taşınır; aralarındaki kablolar da gelir. Oklarla bir kare kaydır.</p>
      <div class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">Hizala</div>
        <div class="grid grid-cols-3 gap-1">
          <ElfButton v-for="[m, t] in ALIGN" :key="m" variant="outline" size="sm" @click="align(m)">{{ t }}</ElfButton>
        </div>
      </div>
      <div class="flex flex-col gap-1">
        <div class="text-xs font-semibold uppercase text-muted-foreground">Dağıt</div>
        <div class="grid grid-cols-2 gap-1">
          <ElfButton variant="outline" size="sm" :disabled="group.nodes + group.notes < 3" title="Aralıkları eşitle (en az 3 öğe)" @click="distribute('x')">Yatay</ElfButton>
          <ElfButton variant="outline" size="sm" :disabled="group.nodes + group.notes < 3" title="Aralıkları eşitle (en az 3 öğe)" @click="distribute('y')">Dikey</ElfButton>
        </div>
      </div>
      <div class="flex flex-wrap gap-1">
        <ElfButton variant="outline" size="sm" title="Ctrl+C" @click="copySelection()">Kopyala</ElfButton>
        <ElfButton variant="outline" size="sm" title="Ctrl+D" @click="duplicate">Çoğalt</ElfButton>
        <ElfButton variant="destructive" size="sm" title="Delete" @click="deleteSelection">Sil</ElfButton>
      </div>
    </template>

    <template v-else>
      <div>
        <div class="text-xs text-muted-foreground">Proje</div>
        <div class="font-semibold">{{ project.name }}</div>
      </div>
      <p class="text-xs text-muted-foreground">Ayrıntılarını düzenlemek için bir parça, kablo, alan ya da not seç. Birden çok parça için Shift ile tıkla ya da boş yerde Shift ile sürükle.</p>
    </template>
  </div>
</template>
