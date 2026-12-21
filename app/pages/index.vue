<script setup lang="ts">
useHead({ title: 'Devre Tasarımı' })

const { project, paired, canUndo, canRedo, undo, redo, runValidation } = useProject()
const canvas = ref<{ focusNode: (id: string) => void }>()
</script>

<template>
  <div class="flex h-dvh flex-col">
    <header class="flex h-12 shrink-0 items-center gap-4 border-b border-border px-4">
      <span class="font-semibold text-primary">Novatron Sim</span>
      <span class="truncate text-sm text-muted-foreground">{{ project.name }}</span>
      <div class="ml-auto flex items-center gap-2">
        <ElfButton variant="ghost" size="sm" :disabled="!canUndo" title="Geri Al (Ctrl+Z)" @click="undo">Geri Al</ElfButton>
        <ElfButton variant="ghost" size="sm" :disabled="!canRedo" title="Yinele (Ctrl+Shift+Z)" @click="redo">Yinele</ElfButton>
        <label class="ml-2 flex items-center gap-2 text-sm text-muted-foreground">
          <ElfSwitch v-model="paired" size="sm" />
          Çift kablo
        </label>
        <ElfButton size="sm" @click="runValidation">Doğrula</ElfButton>
      </div>
    </header>
    <div class="grid min-h-0 flex-1 grid-cols-[16rem_1fr_20rem]">
      <aside class="flex min-h-0 flex-col border-r border-border p-3">
        <PartPalette class="min-h-0 flex-1" />
      </aside>
      <main class="min-h-0" aria-label="Tuval">
        <SimCanvas ref="canvas" />
      </main>
      <aside class="grid min-h-0 grid-rows-2 border-l border-border">
        <section class="min-h-0 overflow-y-auto border-b border-border p-3">
          <h2 class="mb-2 text-xs font-semibold uppercase text-muted-foreground">Seçili parça</h2>
          <InspectorPanel />
        </section>
        <section class="min-h-0 overflow-y-auto p-3">
          <h2 class="mb-2 text-xs font-semibold uppercase text-muted-foreground">Bulgular</h2>
          <FindingsPanel @focus="canvas?.focusNode($event)" />
        </section>
      </aside>
    </div>
  </div>
</template>
