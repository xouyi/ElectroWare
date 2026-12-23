import { buildGuide } from '../../shared/guide'
import { currentItem, itemOrdinal, moveItem, nextAfterTick } from '../../shared/guideFocus'
import { STORAGE_PREFIX, migrateStorage } from '../../shared/storage'

// Ticked guide items per project name, kept apart from the Project JSON.
const KEY = `${STORAGE_PREFIX}guide`
try { migrateStorage(localStorage) } catch { /* storage blocked */ }

function load(): Record<string, string[]> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, string[]> : {}
  } catch { return {} }
}

const open = ref(false)
const printGuide = ref(false)
const index = ref(0)
// The item the user picked (clicking it); empty = the first unticked item of the step. A new step forgets the pick.
const picked = ref<string>()
// Bumped by the "Göster" buttons so the canvas re-centres even when the current item did not change.
const focusTick = ref(0)
// Sync, so a move that sets the step and then the item keeps its item.
watch(index, () => { picked.value = undefined }, { flush: 'sync' })
const all = ref<Record<string, string[]>>(load())

export function useGuide() {
  const { project } = useProject()
  const steps = computed(() => buildGuide(project.value, uiLang.value))
  // Own keys only: a project named "constructor" or "__proto__" must not read Object.prototype.
  const done = computed(() => {
    const ids = Object.hasOwn(all.value, project.value.name) ? all.value[project.value.name] : undefined
    return new Set(Array.isArray(ids) ? ids : [])
  })
  const stepNow = computed(() => steps.value[Math.min(index.value, steps.value.length - 1)])
  const current = computed(() => (steps.value[0]?.id === 'empty' ? undefined : currentItem(stepNow.value, done.value, picked.value)))
  function setCurrent(id: string, show = false) {
    picked.value = id
    if (show) focusTick.value++
  }
  /** "Sonraki" / "Önceki": the next or previous ITEM, crossing into the neighbouring step only past its last / first item. "Sonraki" ticks the item it leaves. */
  function step(dir: 1 | -1) {
    const from = current.value?.id
    const to = moveItem(steps.value, Math.min(index.value, steps.value.length - 1), from, dir)
    if (dir === 1 && from) toggle(from, true)
    if (!to) return
    index.value = to.step
    setCurrent(to.id, true)
  }
  const ordinal = computed(() => itemOrdinal(steps.value, Math.min(index.value, steps.value.length - 1), current.value?.id))
  function toggle(id: string, on: boolean) {
    const next = new Set(done.value)
    if (on) next.add(id)
    else next.delete(id)
    if (on && current.value?.id === id) picked.value = nextAfterTick(stepNow.value, next, id)
    all.value = { ...all.value, [project.value.name]: [...next] }
    try { localStorage.setItem(KEY, JSON.stringify(all.value)) } catch { /* storage blocked: keep ticks in memory */ }
  }
  return { open, printGuide, index, steps, done, toggle, current, setCurrent, focusTick, step, ordinal }
}
