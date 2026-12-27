<script setup lang="ts">
// A run of CAN devices left to right, wrapping like text; a branch hangs under the device it leaves from.
import type { CanBox } from '../../shared/canBus'

defineProps<{ boxes: CanBox[] }>()
const emit = defineEmits<{ focus: [id: string] }>()
</script>

<template>
  <ol class="flex flex-wrap items-start gap-y-3">
    <li v-for="(x, i) in boxes" :key="x.id" class="flex items-start">
      <span v-if="i" class="mt-6 h-px w-4 shrink-0 bg-foreground/50" aria-hidden="true" />
      <div class="flex flex-col">
        <div class="border bg-card px-2 py-1" :class="x.missingId || x.duplicateId ? 'border-destructive' : 'border-border'">
          <button type="button" class="block whitespace-nowrap text-left font-medium underline-offset-2 hover:underline pointer-coarse:min-h-11" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', x.id)">{{ x.name }}</button>
          <div class="flex gap-2 whitespace-nowrap font-mono text-xs">
            <span v-if="x.canId !== undefined" :class="x.duplicateId && 'text-destructive'">ID {{ x.canId }}</span>
            <span v-else-if="x.missingId" class="text-destructive">{{ L('ID yok', 'no ID') }}</span>
            <span v-if="x.terminated" class="bg-primary px-1 text-primary-foreground">120 Ω</span>
          </div>
          <div v-if="x.open" class="whitespace-nowrap text-xs text-destructive">{{ L('sonlandırma yok', 'no termination') }}</div>
        </div>
        <div v-for="branch in x.branches" :key="branch[0]!.id" class="ml-3 border-l border-foreground/50 pt-2">
          <div class="flex items-start">
            <span class="mt-6 h-px w-3 shrink-0 bg-foreground/50" aria-hidden="true" />
            <CanChain :boxes="branch" @focus="emit('focus', $event)" />
          </div>
        </div>
      </div>
    </li>
  </ol>
</template>
