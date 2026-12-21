<script setup lang="ts">
const { theme } = useElfTheme()
// Browser chrome follows the active theme; `nova` is the only dark one.
useHead({
  meta: [
    { name: 'theme-color', content: () => (theme.value === 'nova' ? '#050505' : '#fbfdfb') },
    { name: 'color-scheme', content: () => (theme.value === 'nova' ? 'dark' : 'light') },
  ],
})
</script>

<template>
  <div class="min-h-dvh bg-background font-sans text-foreground antialiased">
    <NuxtPage />
    <ElfToaster position="top-right" close-label="Kapat" label="Bildirimler ({hotkey})" announce-label="Bildirim" />
  </div>
</template>
