<script setup lang="ts">
// One strip per CAN bus (see shared/canBus.ts).
import { canBuses } from '../../shared/canBus'

const emit = defineEmits<{ focus: [id: string] }>()
const { project } = useProject()
const view = computed(() => canBuses(project.value, uiLang.value))
</script>

<template>
  <p v-if="!view.buses.length && !view.off.length" class="p-3 text-muted-foreground">{{ L('CAN hattı yok: bir kontrolcü ve CAN cihazı ekle.', 'No CAN bus yet: add a controller and a CAN device.') }}</p>
  <div v-else class="flex flex-col gap-4 p-3">
    <ul v-if="view.problems.length || view.off.length" class="flex flex-col gap-1 text-destructive">
      <li v-for="p in view.problems" :key="p.message">{{ p.message }}</li>
      <li v-if="view.off.length" class="flex flex-wrap items-center gap-x-3">
        <span>{{ L('Hiçbir CAN hattında değil:', 'On no CAN bus:') }}</span>
        <button v-for="o in view.off" :key="o.id" type="button" class="font-medium underline underline-offset-2 pointer-coarse:min-h-11" :title="L('Tuvalde göster', 'Show on the canvas')" @click="emit('focus', o.id)">{{ o.name }}</button>
      </li>
    </ul>
    <section v-for="b in view.buses" :key="b.name">
      <h3 class="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground"><span class="inline-block h-2.5 w-5 border-2 border-[var(--color-wire-casing)]" :style="{ background: `var(--color-wire-${b.color})` }" :title="L('CAN H kablosunun rengi', 'Colour of the CAN H wire')" />{{ b.name }}</h3>
      <CanChain :boxes="b.chain" @focus="emit('focus', $event)" />
    </section>
  </div>
</template>
