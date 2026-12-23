<script setup lang="ts">
// The symbol beside the wordmark. The yellow mark is unreadable on a light ground, so the light theme takes the tile version.
const { theme } = useElfTheme<string>()
</script>

<template>
  <img :src="theme === 'seaelf' ? '/brand/electroware-icon-small.svg' : '/brand/electroware-symbol-small-color.svg'" alt="" width="24" height="24" class="size-6 shrink-0">
</template>
