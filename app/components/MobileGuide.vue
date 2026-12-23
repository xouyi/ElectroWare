<script setup lang="ts">
// The phone view: the build guide of the current project, read only, with a small diagram that follows the current item.
const { project } = useProject()
const { open } = useGuide()
const { unit } = useSettings()
// The canvas lights the current item only while the guide is open.
onMounted(() => { open.value = true })
onBeforeUnmount(() => { open.value = false })
// A local binding: a template cannot assign to an auto-imported ref.
const lang = uiLang
</script>

<template>
  <div class="flex h-dvh flex-col overflow-hidden">
    <header class="flex shrink-0 items-center gap-2 border-b border-border px-3 py-1">
      <BrandMark />
      <div class="flex min-w-0 flex-1 flex-col leading-tight">
        <span class="text-xs font-semibold text-primary">ElectroWare</span>
        <span class="truncate font-semibold">{{ project.name }}</span>
      </div>
      <ElfButton variant="outline" class="h-11 min-w-11" :aria-label="L(`Ölçü birimi: ${unit === 'metric' ? 'metrik' : 'inç'} (değiştir)`, `Unit: ${unit === 'metric' ? 'metric' : 'inch'} (change)`)" @click="unit = unit === 'metric' ? 'inch' : 'metric'">
        {{ unit === 'metric' ? 'mm' : L('inç', 'in') }}
      </ElfButton>
      <ElfButton variant="outline" class="h-11 min-w-11" :aria-label="L('Dili değiştir: English', 'Change language: Türkçe')" @click="lang = lang === 'tr' ? 'en' : 'tr'">
        {{ uiLang === 'tr' ? 'EN' : 'TR' }}
      </ElfButton>
      <ThemeToggle class="size-11" />
    </header>

    <template v-if="project.nodes.length">
      <!-- The canvas fills its parent: the size lives on this box. -->
      <div class="h-[32dvh] shrink-0 border-b border-border" role="img" :aria-label="L('Devre şeması: şimdiki madde', 'Circuit diagram: current item')">
        <SimCanvas readonly />
      </div>
      <GuidePanel touch class="min-h-0 flex-1" />
      <p class="shrink-0 border-t border-border px-3 py-1.5 text-center text-xs text-muted-foreground">{{ L('Devreyi düzenlemek için bilgisayardan aç.', 'To edit the circuit, open it on a computer.') }}</p>
    </template>
    <ElfEmpty v-else class="min-h-0 flex-1">
      <ElfEmptyHeader>
        <ElfEmptyTitle>{{ L('Henüz proje yok', 'No project yet') }}</ElfEmptyTitle>
        <ElfEmptyDescription>{{ L('Bilgisayarda devreyi çiz, "Dosya → Paylaş"a bas ve bağlantıyı bu telefonda aç: kurulum rehberi burada görünür. Devreyi düzenlemek için bilgisayardan aç.', 'Draw the circuit on a computer, press “File → Share” and open the link on this phone: the build guide appears here. To edit the circuit, open it on a computer.') }}</ElfEmptyDescription>
      </ElfEmptyHeader>
    </ElfEmpty>
  </div>
</template>
