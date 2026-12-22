<script setup lang="ts">
// The phone view: the build guide of the current project, read only, with a small diagram that follows the current item.
const { project } = useProject()
const { open } = useGuide()
const { unit } = useSettings()
// The canvas lights the current item only while the guide is open.
onMounted(() => { open.value = true })
onBeforeUnmount(() => { open.value = false })
</script>

<template>
  <div class="flex h-dvh flex-col overflow-hidden">
    <header class="flex shrink-0 items-center gap-2 border-b border-border px-3 py-1">
      <div class="flex min-w-0 flex-1 flex-col leading-tight">
        <span class="text-xs font-semibold text-primary">ElectroWare</span>
        <span class="truncate font-semibold">{{ project.name }}</span>
      </div>
      <ElfButton variant="outline" class="h-11 min-w-11" :aria-label="`Ölçü birimi: ${unit === 'metric' ? 'metrik' : 'inç'} (değiştir)`" @click="unit = unit === 'metric' ? 'inch' : 'metric'">
        {{ unit === 'metric' ? 'mm' : 'inç' }}
      </ElfButton>
      <ThemeToggle class="size-11" />
    </header>

    <template v-if="project.nodes.length">
      <!-- The canvas fills its parent: the size lives on this box. -->
      <div class="h-[32dvh] shrink-0 border-b border-border" role="img" aria-label="Devre şeması: şimdiki madde">
        <SimCanvas readonly />
      </div>
      <GuidePanel touch class="min-h-0 flex-1" />
      <p class="shrink-0 border-t border-border px-3 py-1.5 text-center text-xs text-muted-foreground">Devreyi düzenlemek için bilgisayardan aç.</p>
    </template>
    <ElfEmpty v-else class="min-h-0 flex-1">
      <ElfEmptyHeader>
        <ElfEmptyTitle>Henüz proje yok</ElfEmptyTitle>
        <ElfEmptyDescription>Bilgisayarda devreyi çiz, "Paylaş"a bas ve bağlantıyı bu telefonda aç: kurulum rehberi burada görünür. Devreyi düzenlemek için bilgisayardan aç.</ElfEmptyDescription>
      </ElfEmptyHeader>
    </ElfEmpty>
  </div>
</template>
