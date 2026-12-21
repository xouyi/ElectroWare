<script setup lang="ts">
useHead({ title: 'Devre Tasarımı' })
</script>

<template>
  <div class="flex h-dvh flex-col">
    <header class="flex h-12 shrink-0 items-center gap-4 border-b border-border px-4">
      <span class="font-semibold text-primary">Novatron Sim</span>
      <span class="text-sm text-muted-foreground">Adsız proje</span>
    </header>
    <div class="grid min-h-0 flex-1 grid-cols-[16rem_1fr_20rem]">
      <aside class="border-r border-border p-3">
        <h2 class="text-xs font-semibold uppercase text-muted-foreground">Parçalar</h2>
      </aside>
      <main class="bg-card" aria-label="Tuval" />
      <aside class="grid grid-rows-2 border-l border-border">
        <section class="border-b border-border p-3">
          <h2 class="text-xs font-semibold uppercase text-muted-foreground">Seçili parça</h2>
        </section>
        <section class="p-3">
          <h2 class="text-xs font-semibold uppercase text-muted-foreground">Bulgular</h2>
        </section>
      </aside>
    </div>
  </div>
</template>
