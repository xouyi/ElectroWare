import { STORAGE_PREFIX } from '../../shared/storage'
import type { LengthUnit } from '../../shared/units'

const KEY = `${STORAGE_PREFIX}settings`

function load(): { unit?: LengthUnit } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')?.unit
    return v === 'metric' || v === 'inch' ? { unit: v } : {}
  } catch { return {} }
}

// Unset until the user picks one; lengths show metric meanwhile.
const stored = ref(load().unit)

export function useSettings() {
  return {
    /** Unit for every length the app shows (strip lengths); wire gauge stays AWG. */
    unit: computed<LengthUnit>({
      get: () => stored.value ?? 'metric',
      set: (v) => {
        stored.value = v
        try { localStorage.setItem(KEY, JSON.stringify({ unit: v })) } catch { /* storage blocked: keep it for this visit */ }
      },
    }),
    /** True once the user has chosen a unit (the guide asks once until then). */
    chosen: computed(() => stored.value !== undefined),
  }
}
