<script setup lang="ts">
// The symbol beside the wordmark. The yellow mark is unreadable on a light ground, so the light theme takes the tile version.
// Above 32 px the logo rules ask for the full cut, not the small one (thicker strokes).
const props = defineProps<{ large?: boolean }>()
const { theme } = useElfTheme<string>()
const file = computed(() => `/brand/electroware-${theme.value === 'bloomelf' ? 'icon' : 'symbol'}${props.large ? '' : '-small'}${theme.value === 'bloomelf' ? '' : '-color'}.svg`)
</script>

<template>
  <img :src="file" alt="" :width="large ? 40 : 24" :height="large ? 40 : 24" class="shrink-0" :class="large ? 'size-10' : 'size-6'">
</template>
