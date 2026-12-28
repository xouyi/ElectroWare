<script setup lang="ts">
// Rule numbers pinned to the terminals they concern on a real circuit, tied to the rows of the table beside it.
import type { Content } from './content'

defineProps<{ t: Content; image: string }>()
const active = ref<string>()

// [pin x, pin y, flag x, flag y] in % of the picture; pins are printed by scripts/landing/capture.mjs.
const SPOTS: Record<string, [px: number, py: number, fx: number, fy: number]> = {
  R601: [69.2, 68.5, 78, 73],
  R609: [73.6, 50.2, 78, 61],
  R615: [10.2, 43.8, 16.5, 57],
  R621: [59, 24.7, 67.6, 25],
  R622: [30, 9, 30, 19],
  R624: [86.3, 24.4, 94, 32],
  R703: [48, 31.5, 41, 24],
  R709: [16.8, 89.6, 25, 89],
}
</script>

<template>
  <div class="grid items-start gap-8 lg:grid-cols-12">
    <div class="relative border border-border lg:col-span-7" @pointerleave="active = undefined">
      <img :src="image" :alt="t.rulesAlt" width="1760" height="1320" loading="lazy" class="block h-auto w-full">
      <svg class="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line v-for="([px, py, fx, fy], rule) in SPOTS" :key="rule" :x1="px" :y1="py" :x2="fx" :y2="fy" class="stroke-primary" stroke-width="1.5" vector-effect="non-scaling-stroke" />
      </svg>
      <!-- A pointer shortcut to the table row; keyboard and screen reader users have the table itself. -->
      <span
        v-for="([, , fx, fy], rule) in SPOTS" :key="rule" aria-hidden="true"
        class="absolute -translate-x-1/2 -translate-y-1/2 cursor-default border border-primary px-1 font-mono text-[11px] leading-5 sm:px-1.5 sm:text-sm sm:leading-6"
        :class="active === rule ? 'bg-primary text-primary-foreground' : 'bg-background text-primary'"
        :style="{ left: `${fx}%`, top: `${fy}%` }" @pointerenter="active = String(rule)" @click="active = String(rule)"
      >{{ rule }}</span>
    </div>
    <table class="w-full border-collapse text-left lg:col-span-5">
      <thead>
        <tr class="border-b-2 border-foreground text-sm">
          <th scope="col" class="w-18 py-2 pl-2 font-semibold">{{ t.ruleHead.number }}</th>
          <th scope="col" class="py-2 font-semibold">{{ t.ruleHead.check }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="[rule, text] in t.rules" :key="rule" class="border-b border-border align-top" :class="active === rule ? 'bg-accent' : ''" @pointerenter="active = rule" @pointerleave="active = undefined">
          <th scope="row" class="py-3 pl-2 font-mono font-normal text-primary">{{ rule }}</th>
          <td class="py-3 pr-2 leading-snug">{{ text }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
