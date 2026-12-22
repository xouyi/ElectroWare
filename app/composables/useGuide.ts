import { buildGuide } from '../../shared/guide'
import { STORAGE_PREFIX, migrateStorage } from '../../shared/storage'

// Ticked guide items per project name, kept apart from the Project JSON.
const KEY = `${STORAGE_PREFIX}guide`
try { migrateStorage(localStorage) } catch { /* storage blocked */ }

function load(): Record<string, string[]> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}

const open = ref(false)
const printGuide = ref(false)
const index = ref(0)
const all = ref<Record<string, string[]>>(load())

export function useGuide() {
  const { project } = useProject()
  const steps = computed(() => buildGuide(project.value))
  const done = computed(() => new Set(all.value[project.value.name] ?? []))
  function toggle(id: string, on: boolean) {
    const next = new Set(done.value)
    if (on) next.add(id)
    else next.delete(id)
    all.value = { ...all.value, [project.value.name]: [...next] }
    try { localStorage.setItem(KEY, JSON.stringify(all.value)) } catch { /* storage blocked: keep ticks in memory */ }
  }
  return { open, printGuide, index, steps, done, toggle }
}
