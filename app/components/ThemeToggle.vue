<script setup lang="ts">
// Sun / moon toggle between the dark (nova) and light (bloomelf) theme. Icons are Lucide's, the set ElfUI itself uses.
const { theme, toggle } = useElfTheme<string>()
const dark = computed(() => theme.value !== 'bloomelf')
</script>

<template>
  <ElfButton variant="ghost" size="icon" type="button" :aria-label="dark ? L('Açık temaya geç', 'Switch to light theme') : L('Koyu temaya geç', 'Switch to dark theme')" :title="dark ? L('Açık temaya geç', 'Switch to light theme') : L('Koyu temaya geç', 'Switch to dark theme')" @click="toggle()">
    <svg v-if="dark" viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
    <svg v-else viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
    </svg>
  </ElfButton>
</template>
