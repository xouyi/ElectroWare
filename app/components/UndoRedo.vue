<script setup lang="ts">
const { canUndo, canRedo, undo, redo } = useProject()
</script>

<template>
  <div class="flex items-center gap-1">
    <ElfButton variant="ghost" size="icon" :disabled="!canUndo" :title="L('Geri Al (Ctrl+Z)', 'Undo (Ctrl+Z)')" :aria-label="L('Geri Al (Ctrl+Z)', 'Undo (Ctrl+Z)')" @click="undo">
      <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
    </ElfButton>
    <ElfButton variant="ghost" size="icon" :disabled="!canRedo" :title="L('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)')" :aria-label="L('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)')" @click="redo">
      <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
    </ElfButton>
  </div>
</template>
