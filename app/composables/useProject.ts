import { toast } from '@xouyi/elfui'
import { catalog } from '../../shared/catalog'
import { validate } from '../../shared/engine/validate'
import { suggestFuses } from '../../shared/engine/fuses'
import type { Finding } from '../../shared/engine/validate'
import { createHistory } from '../../shared/history'
import { addNote, addWire, addZone, emptyProject, moveNote, moveZone, parseProject, recolorNote, recolorZone, removeNode, removeNote, removeZone, renameZone, resizeNote, resizeZone, setNoteText, setZoneDescription } from '../../shared/project'
import type { Note, PortRef, Project, ProjectNode, Rotation, Wire, Zone, ZoneColor } from '../../shared/project'

import { STORAGE_PREFIX, migrateStorage } from '../../shared/storage'

const KEY = `${STORAGE_PREFIX}project`
try { migrateStorage(localStorage) } catch { /* storage blocked */ }

function load(): Project {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { return emptyProject() }
  if (raw === null) return emptyProject()
  try { return parseProject(JSON.parse(raw)) } catch {
    // The first edit overwrites KEY, so keep the unreadable text where nothing writes.
    let kept = true
    try { localStorage.setItem(`${KEY}:backup`, raw) } catch { kept = false }
    toast(`Kayıtlı proje okunamadı, boş proje açıldı.${kept ? ' Eski proje yedek olarak saklandı.' : ''}`, { variant: 'destructive' })
    return emptyProject()
  }
}

const project = ref<Project>(load())
const selection = ref<{ nodeId?: string; wireId?: string; zoneId?: string; noteId?: string }>({})
const paired = ref(true)
const findings = ref<Finding[] | null>(null)
const history = createHistory<Project>()
// Bumped on every history change so canUndo/canRedo stay reactive.
const rev = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
// True while the last change here was adopted from another tab; reset by any change made in this tab.
let adopted = false

function write() {
  clearTimeout(timer)
  timer = undefined
  try { localStorage.setItem(KEY, JSON.stringify(project.value)) } catch { /* storage full or blocked: keep working in memory */ }
}

function save() {
  clearTimeout(timer)
  timer = setTimeout(write, 300)
}

// A closing tab writes its pending edit now instead of losing it with the timer.
window.addEventListener('pagehide', () => { if (timer !== undefined) write() })

// Another tab saved: adopt its project (one undo step back to ours) rather than overwrite it with our next save.
// Not saved back, so two open tabs do not echo the same project to each other.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || e.newValue === null || e.newValue === JSON.stringify(project.value)) return
  let next: Project
  try { next = parseProject(JSON.parse(e.newValue)) } catch { return }
  clearTimeout(timer)
  timer = undefined
  // A run of saves from the other tab is one undo step, so it does not push this tab's own history out.
  if (!adopted) {
    history.push(project.value)
    toast('Proje başka bir sekmede değiştirildi; bu sekme güncellendi. Önceki hâli "Geri Al" ile geri gelir.')
  }
  adopted = true
  project.value = next
  findings.value = null
  selection.value = {}
  rev.value++
})

function set(next: Project) {
  adopted = false
  project.value = next
  findings.value = null
  rev.value++
  save()
}

/** One history entry per call; `change` returns the same object to signal a no-op. */
function commit(change: (p: Project) => Project) {
  const prev = project.value
  const next = change(prev)
  if (next === prev) return
  history.push(prev)
  set(next)
}

const newId = (p: Project) => {
  let id: string
  do id = Math.random().toString(36).slice(2, 8)
  while (p.nodes.some(n => n.id === id))
  return id
}

/** Shallow: nested arrays/objects count as changed unless they are the same reference. */
const unchanged = <T extends object>(a: T, b: T) =>
  Object.keys({ ...a, ...b }).every(k => a[k as keyof T] === b[k as keyof T])

/** Returns `p` itself when the node is missing or `f` changes nothing, so commit() records no undo step. */
function mapNode(p: Project, id: string, f: (n: ProjectNode) => ProjectNode): Project {
  const old = p.nodes.find(n => n.id === id)
  if (!old) return p
  const next = f(old)
  return unchanged(old, next) ? p : { ...p, nodes: p.nodes.map(n => n === old ? next : n) }
}

export function useProject() {
  return {
    project, selection, paired, findings,
    canUndo: computed(() => (rev.value, history.canUndo())),
    canRedo: computed(() => (rev.value, history.canRedo())),
    addNode(device: string, x: number, y: number) {
      if (!Object.hasOwn(catalog, device)) return
      commit((p) => {
        const id = newId(p)
        selection.value = { nodeId: id }
        return { ...p, nodes: [...p.nodes, { id, device, x, y, rotation: 0 }] }
      })
    },
    moveNode: (id: string, x: number, y: number) => commit(p => mapNode(p, id, n => ({ ...n, x, y }))),
    rotateNode: (id: string) => commit(p => mapNode(p, id, n => ({ ...n, rotation: ((n.rotation + 90) % 360) as Rotation }))),
    deleteSelection() {
      const { nodeId, wireId, zoneId, noteId } = selection.value
      if (nodeId) commit(p => removeNode(p, nodeId))
      else if (wireId) commit(p => ({ ...p, wires: p.wires.filter(w => w.id !== wireId) }))
      else if (zoneId) commit(p => removeZone(p, zoneId))
      else if (noteId) commit(p => removeNote(p, noteId))
      selection.value = {}
    },
    /** Adds the wire (and its pair) and selects it, so the inspector shows its gauge and colour and its handles show. */
    connect(from: PortRef, to: PortRef, waypoints: [number, number][] = []) {
      const before = project.value.wires.length
      commit(p => addWire(p, from, to, paired.value, waypoints))
      const added = project.value.wires[before]
      if (added) selection.value = { wireId: added.id }
    },
    patchNode: (id: string, patch: Partial<Omit<ProjectNode, 'id' | 'device'>>) => commit(p => mapNode(p, id, n => ({ ...n, ...patch }))),
    patchWire: (id: string, patch: Partial<Omit<Wire, 'id' | 'from' | 'to'>>) => commit((p) => {
      const old = p.wires.find(w => w.id === id)
      const next = old && { ...old, ...patch }
      return !old || !next || unchanged(old, next) ? p : { ...p, wires: p.wires.map(w => w === old ? next : w) }
    }),
    addZone(z: Omit<Zone, 'id'>) {
      commit((p) => {
        const next = addZone(p, z)
        if (next !== p) selection.value = { zoneId: next.zones!.at(-1)!.id }
        return next
      })
    },
    moveZone: (id: string, dx: number, dy: number) => commit(p => moveZone(p, id, dx, dy)),
    resizeZone: (id: string, r: { x: number; y: number; w: number; h: number }) => commit(p => resizeZone(p, id, r)),
    renameZone: (id: string, name: string) => commit(p => renameZone(p, id, name)),
    recolorZone: (id: string, color: ZoneColor) => commit(p => recolorZone(p, id, color)),
    describeZone: (id: string, text: string) => commit(p => setZoneDescription(p, id, text)),
    addNote(n: Omit<Note, 'id'>) {
      commit((p) => {
        const next = addNote(p, n)
        if (next !== p) selection.value = { noteId: next.notes!.at(-1)!.id }
        return next
      })
    },
    moveNote: (id: string, x: number, y: number) => commit(p => moveNote(p, id, x, y)),
    resizeNote: (id: string, r: { x: number; y: number; w: number; h: number }) => commit(p => resizeNote(p, id, r)),
    setNoteText: (id: string, text: string) => commit(p => setNoteText(p, id, text)),
    recolorNote: (id: string, color: ZoneColor) => commit(p => recolorNote(p, id, color)),
    setSlot: (nodeId: string, slotId: string, amps: number | undefined) => commit(p => mapNode(p, nodeId, (n) => {
      if (n.slots?.[slotId] === amps) return n
      const { [slotId]: _drop, ...rest } = n.slots ?? {}
      return { ...n, slots: amps === undefined ? rest : { ...rest, [slotId]: amps } }
    })),
    undo() {
      const s = history.undo(project.value)
      if (s) { set(s); selection.value = {} }
    },
    redo() {
      const s = history.redo(project.value)
      if (s) { set(s); selection.value = {} }
    },
    runValidation() { findings.value = validate(project.value) },
    /** Recommended fuses in every wired, empty channel (one undo step); validation reruns if it had run. */
    suggestFuses() {
      const had = findings.value !== null
      commit(suggestFuses)
      if (had) findings.value = validate(project.value)
    },
    renameProject: (name: string) => commit(p => (name.trim().slice(0, 60) || 'Yeni proje') === p.name ? p : { ...p, name: name.trim().slice(0, 60) || 'Yeni proje' }),
    /** Replaces the project with a blank one, or with `start()` (e.g. the swerve example). */
    newProject(start: () => Project = emptyProject) { commit(() => start()); selection.value = {} },
    importJson(text: string) {
      try {
        const next = parseProject(JSON.parse(text))
        commit(() => next)
        selection.value = {}
      } catch (e) {
        toast(e instanceof SyntaxError ? 'Dosya geçerli bir JSON değil.' : (e as Error).message, { variant: 'destructive' })
      }
    },
    exportJson: () => JSON.stringify(project.value, null, 2),
  }
}
