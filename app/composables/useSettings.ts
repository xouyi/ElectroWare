import { STORAGE_PREFIX } from '../../shared/storage'
import type { LengthUnit } from '../../shared/units'
import type { Lang } from '../../shared/i18n'

const KEY = `${STORAGE_PREFIX}settings`

function load(): { unit?: LengthUnit; lang?: Lang; paired?: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { unit: v?.unit === 'metric' || v?.unit === 'inch' ? v.unit : undefined, lang: v?.lang === 'tr' || v?.lang === 'en' ? v.lang : undefined, paired: v?.paired === true }
  } catch { return {} }
}

// Unset until the user picks one; lengths show metric meanwhile, and the language follows the browser.
const saved = load()
const stored = ref(saved.unit)
const storedLang = ref(saved.lang)
const storedPaired = ref(saved.paired ?? false)
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify({ unit: stored.value, lang: storedLang.value, paired: storedPaired.value })) } catch { /* storage blocked: keep it for this visit */ }
}

/** Paired wiring: a + wire also draws its − partner, CANH also draws CANL. Off unless switched on. */
export const paired = computed({
  get: () => storedPaired.value,
  set: (v: boolean) => { storedPaired.value = v; persist() },
})

/** The interface language. */
export const uiLang = computed<Lang>({
  get: () => storedLang.value ?? (navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en'),
  set: (v) => { storedLang.value = v; persist() },
})
/** Picks the text of the interface language: L('Geri Al', 'Undo'). Reactive inside templates and computeds. */
export const L = (tr: string, en: string): string => (uiLang.value === 'en' ? en : tr)

export function useSettings() {
  return {
    /** Unit for every length the app shows (strip lengths); wire gauge stays AWG. */
    unit: computed<LengthUnit>({
      get: () => stored.value ?? 'metric',
      set: (v) => { stored.value = v; persist() },
    }),
    /** True once the user has chosen a unit (the guide asks once until then). */
    chosen: computed(() => stored.value !== undefined),
  }
}
