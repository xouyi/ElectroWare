<script lang="ts">
import type { Example } from '../../shared/examples'

export interface Actions {
  newProject: () => void
  openFile: () => void
  saveProject: () => void
  share: () => void
  openRecent: (id: string) => void
  example: (make: Example['make']) => void
  image: (format: 'png' | 'svg', light?: boolean) => void
  print: () => void
  printSheets: () => void
  printLabels: () => void
  saveBom: () => void
  guide: () => void
  connections: () => void
  battery: () => void
}
</script>

<script setup lang="ts">
// The project menus of both layouts, with Settings and the theme. A phone folds them into one "⋯" menu.
defineProps<{ actions: Actions; compact?: boolean }>()
const { theme, toggle } = useElfTheme<string>()
const settingsOpen = ref(false)
</script>

<template>
  <ElfDropdownMenu v-if="compact">
    <ElfDropdownMenuTrigger as-child>
      <ElfButton variant="outline" size="icon" class="size-11" :aria-label="L('Menü', 'Menu')">⋯</ElfButton>
    </ElfDropdownMenuTrigger>
    <!-- Finger-sized rows. -->
    <ElfDropdownMenuContent align="end" class="w-56 [&_[role=menuitem]]:min-h-11">
      <ElfDropdownMenuItem @select="actions.guide()">{{ L('Rehber', 'Guide') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.connections()">{{ L('Bağlantılar', 'Connections') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.battery()">{{ L('Akü', 'Battery') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuSeparator />
      <SimMenus :actions="actions" compact />
      <ElfDropdownMenuSeparator />
      <ElfDropdownMenuItem @select="settingsOpen = true">{{ L('Ayarlar', 'Settings') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="toggle()">{{ theme === 'bloomelf' ? L('Koyu temaya geç', 'Switch to dark theme') : L('Açık temaya geç', 'Switch to light theme') }}</ElfDropdownMenuItem>
    </ElfDropdownMenuContent>
  </ElfDropdownMenu>
  <SimMenus v-else :actions="actions" />
  <SettingsDialog v-model:open="settingsOpen" :hide-trigger="compact" />
  <ThemeToggle v-if="!compact" />
</template>
