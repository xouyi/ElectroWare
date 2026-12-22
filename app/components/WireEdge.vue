<script setup lang="ts">
import type { EdgeProps } from '@vue-flow/core'
import WireBody from './WireBody.vue'
import type { WireData } from './WireBody.vue'

// A thin shell: Vue Flow re-renders every edge with new props when any node changes; WireBody only re-renders when
// its own wire, data or end parts change.
defineProps<EdgeProps<WireData>>()
</script>

<template>
  <WireBody :id="id" :data="data!" :source-node="sourceNode" :target-node="targetNode" />
</template>
