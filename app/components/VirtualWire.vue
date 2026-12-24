<script setup lang="ts">
// A virtual wire (net-label style): a short stub out of each pin ending in a tag that names the other end. Hovering or
// choosing it draws a dashed line across to that end. Drawn inside the edge's group, so clicks, the context menu and
// dimming work as on any wire.
import { useVueFlow } from '@vue-flow/core'
import { toPath } from '../../shared/route'
import type { Pt } from '../../shared/route'
import { TAG_CHAR } from '../../shared/virtual'
import type { Tag } from '../../shared/virtual'
import type { WireData } from './WireBody.vue'

const props = defineProps<{ id: string; data: WireData; stubs?: [Tag & { text: string }, Tag & { text: string }]; color: string; width: number; ends: [Pt, Pt]; tip?: string }>()
const emit = defineEmits<{ hover: [] }>()
const { setCenter, viewport } = useVueFlow()

const hovered = ref(false)
const enter = () => { hovered.value = true; emit('hover') }
const link = computed(() => hovered.value || props.data.selected || props.data.current || props.data.isoLine)
const lit = computed(() => hovered.value || props.data.selected || props.data.current || props.data.highlighted)

/** Double-click on a tag: go to the other end. */
function jump(i: number) {
  const other = props.stubs![i ? 0 : 1]
  const { x, y, w, h } = other.rect
  setCenter(x + w / 2, y + h / 2, { zoom: Math.max(viewport.value.zoom, 1.25), duration: 300 })
}
const centre = (t: Tag) => `translate(${t.rect.x + t.rect.w / 2} ${t.rect.y + t.rect.h / 2})${t.vertical ? ' rotate(-90)' : ''}`
</script>

<template>
  <g v-if="stubs">
    <path v-if="link" data-export-skip :d="toPath(ends)" pointer-events="none" fill="none" stroke="var(--elf-primary)" stroke-width="1.5" stroke-dasharray="6 4" vector-effect="non-scaling-stroke" />
    <g v-for="(t, i) in stubs" :key="i" :data-tag="t.text" @pointerenter="enter" @pointerleave="hovered = false" @dblclick.stop="jump(i)">
      <path v-if="lit" data-export-skip :d="toPath(t.points)" :class="data.current ? 'sim-glow' : ''" pointer-events="none" fill="none" stroke="var(--elf-primary)" :stroke-width="width + 7" stroke-opacity="0.45" />
      <path v-if="data.flagged" data-export-skip :d="toPath(t.points)" pointer-events="none" fill="none" stroke="var(--elf-destructive)" :stroke-width="width + 6" stroke-dasharray="5 4" />
      <path :d="toPath(t.points.slice(1))" pointer-events="none" fill="none" stroke="var(--color-wire-casing, var(--elf-input))" :stroke-width="width + 2" stroke-linejoin="round" />
      <path :d="toPath(t.points.slice(1))" pointer-events="none" fill="none" :stroke="color" :stroke-width="width" stroke-linejoin="round" />
      <path :d="toPath(t.points.slice(0, 2))" pointer-events="none" fill="none" :stroke="color" stroke-width="1.5" />
      <path data-export-skip :d="toPath(t.points)" clip-path="url(#sim-pin-holes)" fill="none" stroke="transparent" :stroke-width="Math.max(10, width + 4)" class="cursor-pointer" style="pointer-events: stroke"><title v-if="tip">{{ tip }}</title></path>
      <g class="sim-vtag">
        <rect :x="t.rect.x" :y="t.rect.y" :width="t.rect.w" :height="t.rect.h" fill="var(--elf-card)" stroke="var(--color-wire-casing, var(--elf-input))" stroke-width="3" class="cursor-pointer" style="pointer-events: all"><title v-if="tip">{{ tip }}</title></rect>
        <rect :x="t.rect.x" :y="t.rect.y" :width="t.rect.w" :height="t.rect.h" pointer-events="none" fill="none" :stroke="color" stroke-width="1.5" />
        <rect v-if="lit || data.flagged" data-export-skip :x="t.rect.x - 3" :y="t.rect.y - 3" :width="t.rect.w + 6" :height="t.rect.h + 6" pointer-events="none" fill="none" :stroke="data.flagged ? 'var(--elf-destructive)' : 'var(--elf-primary)'" stroke-width="1.5" />
        <text class="font-mono select-none" :transform="centre(t)" font-size="9" text-anchor="middle" dominant-baseline="central" fill="var(--elf-foreground)" pointer-events="none" :textLength="t.text.length * TAG_CHAR" lengthAdjust="spacingAndGlyphs">{{ t.text }}</text>
      </g>
    </g>
  </g>
</template>
