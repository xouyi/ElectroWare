<script setup lang="ts">
// File, Examples and Export: each a dropdown in the desktop header, or (compact) a submenu of the phone's "⋯" menu.
import { ElfDropdownMenu, ElfDropdownMenuContent, ElfDropdownMenuSub, ElfDropdownMenuSubContent } from '#components'
import { ago } from '../../shared/recent'
import type { Actions } from './SimActions.vue'

defineProps<{ actions: Actions; compact?: boolean }>()
const { project, recents, removeRecent } = useProject()
const { touch } = useDevice()
// Where useShare opens the system share sheet instead of copying.
const sheet = computed(() => touch.value && typeof navigator.share === 'function')
</script>

<template>
  <component :is="compact ? ElfDropdownMenuSub : ElfDropdownMenu">
    <ElfDropdownMenuSubTrigger v-if="compact">{{ L('Dosya', 'File') }}</ElfDropdownMenuSubTrigger>
    <ElfDropdownMenuTrigger v-else as-child>
      <ElfButton variant="outline" size="sm">{{ L('Dosya', 'File') }}</ElfButton>
    </ElfDropdownMenuTrigger>
    <component :is="compact ? ElfDropdownMenuSubContent : ElfDropdownMenuContent" :align="compact ? undefined : 'end'" class="max-h-[80dvh] w-64" :class="compact && '[&_[role=menuitem]]:min-h-11'">
      <ElfDropdownMenuItem @select="actions.newProject()">{{ L('Yeni proje', 'New project') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.openFile()">{{ L('Aç…', 'Open…') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.saveProject()">{{ L('Kaydet: Proje (JSON)', 'Save: Project (JSON)') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.share()">{{ sheet ? L('Paylaş', 'Share') : L('Paylaş (bağlantıyı kopyala)', 'Share (copy link)') }}</ElfDropdownMenuItem>
      <template v-if="recents.length">
        <ElfDropdownMenuSeparator />
        <ElfDropdownMenuLabel>{{ L('Son projeler', 'Recent projects') }}</ElfDropdownMenuLabel>
        <div v-for="r in recents" :key="r.id" class="flex items-stretch">
          <ElfDropdownMenuItem class="min-w-0 flex-1 flex-col items-start gap-0" :title="r.name" @select="actions.openRecent(r.id)">
            <span class="w-full truncate">{{ r.name }}</span>
            <span class="text-xs text-muted-foreground">{{ L(`${r.project.nodes.length} parça`, `${r.project.nodes.length} ${r.project.nodes.length === 1 ? 'part' : 'parts'}`) }} · {{ ago(r.savedAt, Date.now(), uiLang) }}</span>
          </ElfDropdownMenuItem>
          <ElfDropdownMenuItem class="shrink-0 justify-center text-muted-foreground" :title="L('Listeden sil', 'Remove from the list')" :aria-label="L(`Listeden sil: ${r.name}`, `Remove from the list: ${r.name}`)" @select.prevent="removeRecent(r.id)">
            <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </ElfDropdownMenuItem>
        </div>
      </template>
    </component>
  </component>
  <component :is="compact ? ElfDropdownMenuSub : ElfDropdownMenu">
    <ElfDropdownMenuSubTrigger v-if="compact">{{ L('Örnekler', 'Examples') }}</ElfDropdownMenuSubTrigger>
    <ElfDropdownMenuTrigger v-else as-child>
      <ElfButton variant="outline" size="sm">{{ L('Örnekler', 'Examples') }}</ElfButton>
    </ElfDropdownMenuTrigger>
    <component :is="compact ? ElfDropdownMenuSubContent : ElfDropdownMenuContent" :align="compact ? undefined : 'end'" class="w-64" :class="compact && '[&_[role=menuitem]]:min-h-11'">
      <ElfDropdownMenuItem @select="actions.example('swerve')">{{ L('Swerve şasi', 'Swerve chassis') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.example('competition')">{{ L('Systemcore yarışma robotu', 'Systemcore competition robot') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.example('systemcore')">{{ L('Systemcore robotu (2027)', 'Systemcore robot (2027)') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.example('virtual')">{{ L('Sanal kablolu robot', 'Virtual-wire robot') }}</ElfDropdownMenuItem>
    </component>
  </component>
  <component :is="compact ? ElfDropdownMenuSub : ElfDropdownMenu">
    <ElfDropdownMenuSubTrigger v-if="compact">{{ L('Dışa aktar', 'Export') }}</ElfDropdownMenuSubTrigger>
    <ElfDropdownMenuTrigger v-else as-child>
      <ElfButton variant="outline" size="sm">{{ L('Dışa aktar', 'Export') }}</ElfButton>
    </ElfDropdownMenuTrigger>
    <component :is="compact ? ElfDropdownMenuSubContent : ElfDropdownMenuContent" :align="compact ? undefined : 'end'" class="w-64" :class="compact && '[&_[role=menuitem]]:min-h-11'">
      <ElfDropdownMenuLabel>{{ L('Resim', 'Picture') }}</ElfDropdownMenuLabel>
      <ElfDropdownMenuItem @select="actions.image('png')">PNG</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.image('svg')">SVG</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.image('png', true)">{{ L('PNG (açık zemin)', 'PNG (light background)') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.image('svg', true)">{{ L('SVG (açık zemin)', 'SVG (light background)') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuSeparator />
      <ElfDropdownMenuLabel>{{ L('Yazdır / PDF', 'Print / PDF') }}</ElfDropdownMenuLabel>
      <ElfDropdownMenuItem @select="actions.print()">{{ L('Şema ve rehber', 'Diagram and guide') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem @select="actions.printSheets()">{{ L('Alt sistem sayfaları', 'Subsystem sheets') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuItem :disabled="!project.wires.length" @select="actions.printLabels()">{{ L('Kablo etiketleri', 'Wire labels') }}</ElfDropdownMenuItem>
      <ElfDropdownMenuSeparator />
      <ElfDropdownMenuItem @select="actions.saveBom()">{{ L('Malzeme listesi (CSV)', 'Parts list (CSV)') }}</ElfDropdownMenuItem>
    </component>
  </component>
</template>
