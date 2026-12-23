<script setup lang="ts">
const { theme } = useElfTheme()
// Browser chrome follows the active theme's own tokens; `theme` is read so the tags update on a switch
// (ElfUI sets data-theme synchronously, before the head re-renders).
const root = () => (theme.value, getComputedStyle(document.documentElement))
useHead({
  htmlAttrs: { lang: () => uiLang.value },
  meta: [
    { name: 'theme-color', content: () => root().getPropertyValue('--elf-background').trim() },
    { name: 'color-scheme', content: () => root().colorScheme },
  ],
})
</script>

<template>
  <!-- ElfUI's own labels (close, search, empty states) follow the interface language too. -->
  <ElfConfigProvider :locale="uiLang">
    <div class="min-h-dvh bg-background font-sans text-foreground antialiased">
      <NuxtPage />
      <ElfToaster position="bottom-right" :close-label="L('Kapat', 'Close')" :label="L('Bildirimler ({hotkey})', 'Notifications ({hotkey})')" :announce-label="L('Bildirim', 'Notification')" />
    </div>
  </ElfConfigProvider>
</template>
