<script setup lang="ts">
import type { Ref } from 'vue'
import { Handle, Position, useVueFlow } from '@vue-flow/core'
import type { NodeProps } from '@vue-flow/core'
import { canConnect, rotatePoint } from '../../shared/project'
import type { ProjectNode } from '../../shared/project'
import { shortOf } from '../../shared/catalog'
import type { DeviceDef, PortDef, PortKind } from '../../shared/catalog'
import { ringSize } from '../../shared/pinRing'
import { portLabel } from '../../shared/wireInfo'
import { pinGaps } from '../utils/pins'
import { FLIP, pinLayout, slotBoxes } from '../utils/pinLabels'
import type { Side } from '../utils/pinLabels'
import type { PortRef } from '../../shared/project'

export interface DeviceData { node: ProjectNode; def: DeviceDef; focused: boolean; flagged: boolean; highlighted: boolean; current: boolean; shine: boolean; dimmed?: number; ends: { port: string; n: 1 | 2 }[]; callout?: string }

const props = defineProps<NodeProps<DeviceData>>()
const { connectionStartHandle, updateNodeInternals, findNode, viewport } = useVueFlow()
// A body without an image keeps its name readable when the view is zoomed out (font size multiplier, 1 = none); an export sets --nk to 1.
const nameK = computed(() => Math.round(Math.min(4, Math.max(1, 1.1 / viewport.value.zoom)) * 10) / 10)
// Wire being drawn by clicks (SimCanvas): its start pin and the pin a click would take.
const draw = inject<Ref<{ from: PortRef; target?: PortRef } | null>>('sim-draw', ref(null))
// The pin a click would start a wire from (nearest within reach of the pointer).
const hover = inject<Ref<PortRef | null>>('sim-hover', ref(null))

const CELL = 16
// No hover with a finger: a selected part shows every pin's name, the quiet ones too.
const touch = inject<Ref<boolean>>('sim-touch', ref(false))
const PIN_COLOR: Record<PortKind, string> = {
  power_pos: 'var(--color-wire-red)',
  power_neg: 'var(--color-wire-black)',
  can_h: 'var(--color-wire-yellow)',
  can_l: 'var(--color-wire-green)',
  motor_phase: 'var(--color-wire-white)',
  signal: 'var(--color-wire-blue)',
  ethernet: 'var(--color-wire-orange)',
  any: 'var(--elf-muted-foreground)',
}

const def = computed(() => props.data.def)
const { litLeds, screensOn } = useProject()
const lit = computed(() => litLeds.value.has(props.id))
const screenOn = computed(() => screensOn.value.has(props.id))
const rotation = computed(() => props.data.node.rotation)
const turned = computed(() => rotation.value === 90 || rotation.value === 270)
const boxW = computed(() => (turned.value ? def.value.height : def.value.width) * CELL)
const boxH = computed(() => (turned.value ? def.value.width : def.value.height) * CELL)
const center = computed(() => ({ x: boxW.value / 2, y: boxH.value / 2 }))

/** Device-frame cells -> rotated box pixels. */
function rot(x: number, y: number) {
  const d = rotatePoint(def.value, rotation.value, x, y)
  return { x: d.x * CELL, y: d.y * CELL }
}

const LABEL_TRANSFORM: Record<Side, string> = {
  left: 'translate(-100%, -50%)', right: 'translate(0, -50%)', above: 'translate(-50%, -100%)', below: 'translate(-50%, 0)',
}

const pins = computed(() => pinLayout(def.value, rotation.value, CELL))

const startPort = computed(() => {
  const h = connectionStartHandle.value
  const [nodeId, id] = h?.id ? [h.nodeId, h.id] : draw.value?.from ?? []
  if (!nodeId || !id) return undefined
  const n = findNode<DeviceData>(nodeId)
  return n ? { nodeId, port: n.data.def.ports.find(x => x.id === id) } : undefined
})

function pinState(port: PortDef) {
  const s = startPort.value
  if (!s?.port) return hover.value?.[0] === props.id && hover.value[1] === port.id ? 'is-target' : ''
  if (s.nodeId === props.id && s.port.id === port.id) return 'is-from'
  const t = draw.value?.target
  if (t && t[0] === props.id && t[1] === port.id) return 'is-target'
  return canConnect(s.port, port) ? 'is-ok' : 'is-dim'
}

const gaps = computed(() => pinGaps(def.value, CELL))
// One ring per pin, whatever its state: sizes and the 2 px line are kept in screen px at any zoom.
const RING: Record<string, { line: number; color: string }> = {
  'is-from': { line: 2, color: 'var(--elf-foreground)' },
  'is-target': { line: 2, color: 'var(--elf-primary)' },
  'is-ok': { line: 1, color: 'var(--elf-primary)' },
}
function ringStyle(pin: typeof pins.value[number], line: number, color: string) {
  const side = `${ringSize(pin.size, gaps.value.get(pin.port.id)!, viewport.value.zoom)}px`
  return { left: `${pin.p.x}px`, top: `${pin.p.y}px`, width: side, height: side, transform: 'translate(-50%, -50%)', boxShadow: `inset 0 0 0 ${line / viewport.value.zoom}px ${color}` }
}

const slots = computed(() => slotBoxes(def.value, rotation.value, CELL).map(s => ({ ...s, amps: props.data.node.slots?.[s.id] })))

const imgFailed = ref(false)
// One failed load (server restarting, network blip) must not strip the picture for good: try again a few times.
let imgTries = 0
function onImgError() {
  imgFailed.value = true
  if (imgTries++ < 5) setTimeout(() => { imgFailed.value = false }, 3000)
}

/** "5+"/"5-" -> "Kanal 5"; otherwise the labels' shared start without the polarity sign. */
function autoCaption(labels: string[]) {
  let pre = labels[0] ?? ''
  for (const l of labels) while (!l.startsWith(pre)) pre = pre.slice(0, -1)
  pre = pre.replace(/[\s+-]+$/, '')
  return /^\d+$/.test(pre) ? `${L('Kanal', 'Channel')} ${pre}` : pre.replace('/', ' ')
}

// A body without an image shows what each port group is: beside its fuse slot when there is one, else just inside the pins.
const captions = computed(() => {
  if (def.value.image && !imgFailed.value) return []
  const groups = new Map<string, typeof pins.value>()
  for (const x of pins.value) if (x.port.group) groups.set(x.port.group, [...(groups.get(x.port.group) ?? []), x])
  return [...groups].flatMap(([g, ps]) => {
    const text = def.value.groupLabels?.[g] ?? autoCaption(ps.map(x => x.port.label))
    if (!text) return []
    const slot = slots.value.find(s => s.group === g)
    const mx = ps.reduce((a, x) => a + x.p.x, 0) / ps.length
    const my = ps.reduce((a, x) => a + x.p.y, 0) / ps.length
    let side = ps[0]!.side
    const off = ps[0]!.size / 2 + 3
    let x = side === 'left' ? mx - off : side === 'right' ? mx + off : mx
    let y = side === 'above' ? my - off : side === 'below' ? my + off : my
    // With a slot it runs from the slot back toward the pins, so facing columns of seats never collide.
    if (slot) {
      if (side === 'left' || side === 'right') x = slot.x + (side === 'left' ? 13 : -13)
      else y = slot.y + (side === 'above' ? 13 : -13)
      side = FLIP[side]
    }
    // Without a slot the caption sits where the pin labels appear; those say the same, so it steps aside for them.
    return [{ g, text, x, y, side, slotted: !!slot }]
  })
})
// Largest font (px) at which the longest word of the name still fits the body width.
const nameFit = computed(() => Math.floor((boxW.value - 8) / (Math.max(...(def.value.shortName ?? def.value.name).split(/\s+/).map(w => w.length)) * 0.6)))
watch(() => def.value.image, () => { imgFailed.value = false })
watch(rotation, () => nextTick(() => updateNodeInternals([props.id])))

// Port labels on 16px rows collide, so they show only when they help: the pin a click would take, a connection drag, or a selected device.
const showLabels = computed(() => props.selected || !!connectionStartHandle.value || !!draw.value)

const portPositions = computed(() => pins.value.map(x => (x.p.x > center.value.x ? Position.Right : Position.Left)))
</script>

<template>
  <div
    class="group relative"
    :data-dim="data.dimmed ? true : undefined"
    :style="{ width: `${boxW}px`, height: `${boxH}px`, opacity: data.dimmed }"
    :aria-label="def.name"
  >
    <!-- Focus, finding, guide and selection frames are editing chrome: they stay out of exports. -->
    <!-- The isolated parts themselves (not the ones they are wired to) glow. -->
    <div v-if="data.shine" data-export-skip class="pointer-events-none absolute -inset-2 border-2 border-primary" style="box-shadow: 0 0 18px 4px var(--elf-primary)" />
    <div v-if="data.current" data-export-skip class="sim-glow-box pointer-events-none absolute -inset-2 border-[3px]" style="border-color: var(--elf-primary)" />
    <div
      v-if="data.focused || data.flagged || (data.highlighted && !data.current) || selected"
      data-export-skip
      class="pointer-events-none absolute"
      :class="data.focused ? '-inset-1 border-2' : data.highlighted ? '-inset-1 border-2 opacity-60' : '-inset-[3px] border'"
      :style="{ borderColor: data.focused || data.flagged ? 'var(--elf-destructive)' : 'var(--elf-primary)' }"
    />
    <!-- Name tag above the top-left corner, clear of top-edge pins (up to 7px out) and the selection outline. -->
    <span
      data-export-skip
      class="pointer-events-none absolute bottom-[calc(100%+9px)] left-0 z-10 border border-border bg-card px-1 py-px font-sans text-[10px] leading-tight whitespace-nowrap text-foreground"
      :class="selected ? 'block' : 'hidden group-hover:block'"
    ><template v-if="data.node.label"><span class="font-semibold">{{ data.node.label }}</span> · </template>{{ shortOf(def) }}</span>
    <img
      v-if="def.image && !imgFailed"
      :src="def.image"
      alt=""
      draggable="false"
      class="pointer-events-none absolute max-w-none select-none"
      :style="{
        width: `${def.width * CELL}px`,
        height: `${def.height * CELL}px`,
        left: `${(boxW - def.width * CELL) / 2}px`,
        top: `${(boxH - def.height * CELL) / 2}px`,
        transform: `rotate(${rotation}deg)`,
      }"
      @error="onImgError"
    >
    <!-- A body with fuse slots keeps its middle for the channel captions, so its name sits low, clear of the bottom-edge pins. -->
    <div
      v-else
      class="absolute inset-0 flex justify-center overflow-hidden border-2 border-input bg-muted p-1 text-center font-semibold leading-tight break-words text-foreground"
      :class="def.slots?.length ? 'items-end pb-4' : 'items-center'"
      :style="{ fontSize: `max(7px, min(calc(14px * var(--nk, ${nameK})), ${nameFit}px))` }"
    >
      {{ def.shortName ?? def.name }}
    </div>
    <!-- A strip that is powered and driven shows it: five LEDs over the ones in the picture, cycling through the rainbow. -->
    <div
      v-if="lit"
      class="pointer-events-none absolute"
      :style="{
        width: `${def.width * CELL}px`,
        height: `${def.height * CELL}px`,
        left: `${(boxW - def.width * CELL) / 2}px`,
        top: `${(boxH - def.height * CELL) / 2}px`,
        transform: `rotate(${rotation}deg)`,
      }"
    >
      <span
        v-for="i in 5"
        :key="i"
        class="led absolute top-1/2 size-3 -translate-1/2"
        :style="{ left: `${15.4 + (i - 1) * 18.4}%`, '--led': `hsl(${(i - 1) * 72} 100% 55%)`, animationDelay: `${-(i - 1) * 0.4}s` }"
      />
    </div>
    <!-- A powered Systemcore shows a battery voltage and a little activity on its screen (for fun; nothing is simulated). -->
    <div
      v-if="screenOn"
      class="pointer-events-none absolute"
      :style="{
        width: `${def.width * CELL}px`,
        height: `${def.height * CELL}px`,
        left: `${(boxW - def.width * CELL) / 2}px`,
        top: `${(boxH - def.height * CELL) / 2}px`,
        transform: `rotate(${rotation}deg)`,
      }"
    >
      <div class="screen absolute flex flex-col items-center justify-center gap-0.5 font-mono font-bold leading-none" style="left: 33%; top: 32.7%; width: 17.1%; height: 17.7%">
        <span class="screen-volts text-[9px]" />
        <span class="flex h-1.5 items-end gap-px"><i v-for="i in 6" :key="i" class="screen-bar w-1" :style="{ animationDelay: `${-i * 0.23}s` }" /></span>
      </div>
    </div>
    <!-- Photos carry no maker's marks, so every pictured part says what it is, just under the body. -->
    <span
      v-if="def.image && !imgFailed"
      class="part-caption pointer-events-none absolute top-[calc(100%+3px)] left-1/2 flex -translate-x-1/2 flex-col items-center bg-background/80 px-0.5 text-center font-mono leading-tight whitespace-nowrap text-foreground"
      :style="{ fontSize: `calc(8px * var(--nk, ${Math.min(2, nameK)}))` }"
    >{{ shortOf(def) }}<span v-if="data.node.label && data.node.label.toLowerCase() !== shortOf(def)?.toLowerCase()" class="text-muted-foreground">{{ data.node.label }}</span></span>

    <!-- Printed captions turn with a quarter-turned body (read bottom to top) so they keep their place on the image. -->
    <span
      v-for="(l, i) in def.labels ?? []"
      :key="`l${i}`"
      class="pointer-events-none absolute bg-background/70 px-px font-mono text-[7px] leading-none whitespace-nowrap text-foreground/85"
      :style="{ left: `${rot(l.x, l.y).x}px`, top: `${rot(l.x, l.y).y}px`, transform: `translate(-50%, -50%)${turned ? ' rotate(-90deg)' : ''}` }"
    >{{ l.text }}</span>

    <span
      v-for="c in captions"
      v-show="c.slotted || !showLabels"
      :key="`c${c.g}`"
      class="pointer-events-none absolute font-mono text-[8px] leading-none font-semibold whitespace-nowrap text-foreground"
      :style="{ left: `${c.x}px`, top: `${c.y}px`, transform: LABEL_TRANSFORM[c.side] }"
    >{{ c.text }}</span>

    <span
      v-for="s in slots"
      :key="s.id"
      class="pointer-events-none absolute flex items-center justify-center bg-background/80 font-mono text-[7px] leading-none"
      :class="s.amps ? 'border border-foreground text-foreground' : 'border border-dashed border-muted-foreground'"
      :style="{ left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px`, transform: 'translate(-50%, -50%)' }"
    ><span :class="turned ? '-rotate-90' : ''">{{ s.amps ? `${s.amps}A` : '' }}</span></span>

    <span
      v-for="pin in pins"
      v-show="(showLabels && (!pin.port.quietLabel || (touch && selected))) || (hover?.[0] === id && hover[1] === pin.port.id)"
      :key="`t${pin.port.id}`"
      class="pointer-events-none absolute bg-background/80 px-px font-mono text-[7px] leading-none whitespace-nowrap text-foreground"
      :style="{ left: `${pin.label.cx}px`, top: `${pin.label.cy}px`, transform: `translate(-50%, -50%)${pin.label.vertical ? ' rotate(-90deg)' : ''}` }"
    >{{ pin.port.shortLabel ?? pin.port.label }}</span>

    <!-- The two ends of the guide's wire: a ring on the pin and a "1" (start end) or "2" (end) badge, matching the panel. -->
    <template v-for="e in data.ends" :key="`e${e.port}`">
      <template v-for="pin in pins.filter(x => x.port.id === e.port)" :key="pin.port.id">
        <span v-if="!RING[pinState(pin.port)]" data-export-skip class="sim-ring pointer-events-none absolute z-20" :data-pin="pin.port.id" :style="ringStyle(pin, 2, 'var(--elf-primary)')" />
        <span data-export-skip class="pointer-events-none absolute z-20 flex size-4 items-center justify-center bg-primary text-[10px] leading-none font-bold text-primary-foreground" :style="{ left: `${pin.p.x}px`, top: `${pin.p.y}px`, transform: `translate(${pin.p.x > center.x ? 8 : -24}px, -22px)` }">{{ e.n }}</span>
      </template>
    </template>
    <!-- Guide tag for a step about a part (not a wire). -->
    <div
      v-if="data.callout"
      data-export-skip
      class="pointer-events-none absolute left-1/2 z-30 w-max max-w-72 border-2 border-primary bg-card px-2 py-1 text-xs leading-snug font-semibold text-foreground"
      :style="{ bottom: 'calc(100% + 14px)', transform: `translateX(-50%) scale(${1 / viewport.zoom})`, transformOrigin: 'bottom center' }"
    >{{ data.callout }}</div>

    <!-- The pin a click would take, the wire's start and the pins it may end on. -->
    <template v-for="pin in pins" :key="`r${pin.port.id}`">
      <span
        v-if="RING[pinState(pin.port)]"
        data-export-skip
        class="sim-ring pointer-events-none absolute z-20"
        :data-pin="pin.port.id"
        :style="ringStyle(pin, RING[pinState(pin.port)]!.line, RING[pinState(pin.port)]!.color)"
      />
    </template>
    <Handle
      v-for="(pin, i) in pins"
      :id="pin.port.id"
      :key="pin.port.id"
      type="source"
      :position="portPositions[i]"
      :aria-label="portLabel(pin.port.label, uiLang)"
      class="sim-pin"
      :class="pinState(pin.port)"
      :style="{
        left: `${pin.p.x}px`,
        top: `${pin.p.y}px`,
        width: `${pin.size}px`,
        height: `${pin.size}px`,
        background: PIN_COLOR[pin.port.kind],
      }"
    />
  </div>
</template>

<style scoped>
.sim-pin {
  right: auto;
  bottom: auto;
  transform: translate(-50%, -50%);
  border: 1px solid var(--elf-muted-foreground);
  transition: opacity 80ms;
}

/* The states only lift the pin; the ring above draws them. No scale here: it would shift the pin off its centre. */
.sim-pin.is-from {
  z-index: 10;
}

/* A pin is hit from a few px around it. */
.sim-pin::after {
  content: '';
  position: absolute;
  inset: -2px;
}

.sim-pin.is-target {
  z-index: 12;
}

.sim-pin.is-ok {
  z-index: 5;
}

.sim-pin.is-dim {
  opacity: 0.2;
}

.led {
  background: var(--led);
  box-shadow: 0 0 8px 2px var(--led);
  animation: led-hue 2s linear infinite;
}
@keyframes led-hue {
  to { filter: hue-rotate(360deg); }
}
.screen {
  color: #4ade80;
  text-shadow: 0 0 4px #4ade80;
}
.screen-volts::after {
  content: '12.6V';
  animation: screen-volts 3s steps(1) infinite;
}
.screen-bar {
  height: 100%;
  background: currentColor;
  transform-origin: bottom;
  animation: screen-bar 0.9s ease-in-out infinite alternate;
}
@keyframes screen-volts {
  33% { content: '12.4V'; }
  66% { content: '12.7V'; }
}
@keyframes screen-bar {
  from { transform: scaleY(0.2); }
  to { transform: scaleY(1); }
}
@media (prefers-reduced-motion: reduce) {
  .led, .screen-volts::after, .screen-bar { animation: none; }
}
</style>
