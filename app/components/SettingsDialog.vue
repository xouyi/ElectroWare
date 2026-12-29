<script setup lang="ts">
// Every preference lives here; the header keeps only the sun / moon shortcut for the theme.
const { theme, setTheme } = useElfTheme<string>()
const { unit } = useSettings()
// Local bindings: a template cannot assign to an auto-imported ref.
const lang = uiLang
const pairedWires = paired
// The phone opens it from its menu, without the button.
defineProps<{ hideTrigger?: boolean }>()
const open = defineModel<boolean>('open')
</script>

<template>
  <ElfDialog v-model:open="open">
    <ElfDialogTrigger v-if="!hideTrigger" as-child>
      <ElfButton variant="outline" size="sm">{{ L('Ayarlar', 'Settings') }}</ElfButton>
    </ElfDialogTrigger>
    <ElfDialogContent :show-close-button="false" class="max-h-[90dvh] overflow-y-auto sm:max-w-md">
      <ElfDialogHeader>
        <ElfDialogTitle>{{ L('Ayarlar', 'Settings') }}</ElfDialogTitle>
        <ElfDialogDescription>{{ L('Seçimlerin bu tarayıcıda saklanır.', 'Your choices are saved in this browser.') }}</ElfDialogDescription>
      </ElfDialogHeader>

      <section class="flex flex-col gap-2 border-t border-border pt-3">
        <h3 class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Kablolama', 'Wiring') }}</h3>
        <label class="flex items-center gap-2 text-sm">
          <ElfSwitch v-model="pairedWires" size="sm" aria-describedby="paired-help" />
          {{ L('Çift kablo', 'Paired wires') }}
        </label>
        <p id="paired-help" class="text-xs text-muted-foreground">
          {{ L('+ kablosunu çekince − eşi (CANH çekince CANL) yanına kendiliğinden çekilir; güç ve CAN çiftlerini tek seferde bağlamak istediğinde aç. Çizerken P tuşuyla da açılır.', 'Drawing a + wire also draws its − partner beside it (CANH also draws CANL); turn it on to connect power and CAN pairs in one go. P toggles it while you draw.') }}
        </p>
      </section>

      <section class="flex flex-col gap-2 border-t border-border pt-3">
        <h3 id="set-lang" class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Dil / Language', 'Language') }}</h3>
        <ElfRadioGroup v-model="lang" aria-labelledby="set-lang" class="flex gap-4">
          <label class="flex items-center gap-2 text-sm"><ElfRadioGroupItem value="tr" />Türkçe</label>
          <label class="flex items-center gap-2 text-sm"><ElfRadioGroupItem value="en" />English</label>
        </ElfRadioGroup>
      </section>

      <section class="flex flex-col gap-2 border-t border-border pt-3">
        <h3 id="set-theme" class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Tema', 'Theme') }}</h3>
        <ElfRadioGroup :model-value="theme === 'bloomelf' ? 'bloomelf' : 'nova'" aria-labelledby="set-theme" class="flex gap-4" @update:model-value="setTheme(String($event))">
          <label class="flex items-center gap-2 text-sm"><ElfRadioGroupItem value="nova" />{{ L('Koyu', 'Dark') }}</label>
          <label class="flex items-center gap-2 text-sm"><ElfRadioGroupItem value="bloomelf" />{{ L('Açık', 'Light') }}</label>
        </ElfRadioGroup>
      </section>

      <section class="flex flex-col gap-2 border-t border-border pt-3">
        <h3 id="set-unit" class="text-xs font-semibold uppercase text-muted-foreground">{{ L('Ölçü birimi', 'Unit') }}</h3>
        <ElfRadioGroup v-model="unit" aria-labelledby="set-unit" class="flex gap-4">
          <label class="flex items-center gap-2 text-sm"><ElfRadioGroupItem value="metric" />{{ L('Metrik (mm / cm)', 'Metric (mm / cm)') }}</label>
          <label class="flex items-center gap-2 text-sm"><ElfRadioGroupItem value="inch" />{{ L('İnç', 'Inch') }}</label>
        </ElfRadioGroup>
      </section>

      <ElfDialogFooter>
        <ElfDialogClose as-child><ElfButton variant="outline" size="sm">{{ L('Kapat', 'Close') }}</ElfButton></ElfDialogClose>
      </ElfDialogFooter>
    </ElfDialogContent>
  </ElfDialog>
</template>
