import { litStrips, poweredScreens } from '../../shared/engine/lit'
import { toast } from '@xouyi/elfui'
import { paintBuses, recolorBus } from '../../shared/canBus'
import { catalog } from '../../shared/catalog'
import { validate } from '../../shared/engine/validate'
import { suggestFuses } from '../../shared/engine/fuses'
import type { Finding } from '../../shared/engine/validate'
import { relocalize } from '../../shared/builtins'
import { createHistory } from '../../shared/history'
import { addNote, addWire, newNodeId, addZone, emptyProject, moveNote, nodesInZone, parseProject, recolorNote, recolorZone, removeNote, removeZone, renameZone, resizeNote, resizeZone, setNoteText, setZoneDescription } from '../../shared/project'
import type { BatteryModel, Note, PortRef, Project, ProjectNode, Rotation, Wire, Zone, ZoneColor } from '../../shared/project'

import { followParts, isolated } from '../../shared/isolate'
import { dropStaleCorners, outgoingWires, setVirtual, virtualizeNew } from '../../shared/virtual'
import { moveEnd, removeJoining, spliceEnd, spliceRefusal, splicePair, spliceWire } from '../../shared/splice'
import type { Pt } from '../../shared/route'
import { carryBoards, freeMxpHost, landed, mxpHost, mxpSeat } from '../../shared/mxp'
import { alignGroup, clipBounds, copyGroup, distributeGroup, moveGroup, moveZone, parseClip, pasteClip, removeGroup } from '../../shared/group'
import type { Align, Clip } from '../../shared/group'
import { STORAGE_PREFIX, migrateStorage } from '../../shared/storage'
import { isBlank, readRecent, record, recordable, remove, setMakingRoom, writeRecent } from '../../shared/recent'

const KEY = `${STORAGE_PREFIX}project`
const ID_KEY = `${STORAGE_PREFIX}project-id`
const RECENT_KEY = `${STORAGE_PREFIX}recent`
try { migrateStorage(localStorage) } catch { /* storage blocked */ }

function load(): Project {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { return emptyProject(uiLang.value) }
  if (raw === null) return emptyProject(uiLang.value)
  try { return relocalize(parseProject(JSON.parse(raw)), uiLang.value) } catch {
    // The first edit overwrites KEY, so keep the unreadable text where nothing writes.
    let kept = true
    try { localStorage.setItem(`${KEY}:backup`, raw) } catch { kept = false }
    toast(L(`Kayıtlı proje okunamadı, boş proje açıldı.${kept ? ' Eski proje yedek olarak saklandı.' : ''}`, `The saved project could not be read; an empty one was opened.${kept ? ' The old project was kept as a backup.' : ''}`), { variant: 'destructive' })
    return emptyProject(uiLang.value)
  }
}

const newSlot = () => Math.random().toString(36).slice(2, 10)
const storedSlot = () => { try { return localStorage.getItem(ID_KEY) } catch { return null } }
const listRecent = () => { try { return readRecent(localStorage, RECENT_KEY) } catch { return [] } }

// CAN H wires wear their bus's colour (shared/canBus.ts): applied to every project that comes in or changes.
const loaded = paintBuses(load())
const project = ref<Project>(loaded)
// The open project's place in the recent list. A blank start (nothing stored, or unreadable) must not take over the
// entry of the project that was there.
const slot = ref((!isBlank(loaded) && storedSlot()) || newSlot())
const recent = shallowRef(listRecent())
// The slot each project in the undo history belongs to: undo can go back to the project that was open before.
const slotOf = new WeakMap<Project, string>()
/** The open project, about to go into the history. */
const leaving = () => { slotOf.set(project.value, slot.value); return project.value }
/** One part, wire, zone or note; or a group of parts and notes (`nodeIds` / `noteIds`, two items or more). */
export interface Selection { nodeId?: string; wireId?: string; zoneId?: string; noteId?: string; nodeIds?: string[]; noteIds?: string[] }
const selection = ref<Selection>({})
// The isolated parts (the rest of the canvas is dimmed; see shared/isolate.ts). A view: never saved, shared or undone.
const isolation = shallowRef<ReadonlySet<string> | null>(null)
const setIsolation = (ids: Iterable<string>) => {
  const next = new Set(ids)
  isolation.value = next.size ? next : null
}
// Ctrl+C keeps the copy here too, so pasting works where the system clipboard cannot be read.
let clipboard: Clip | undefined
const CLIP_TEXT_MAX = 2_000_000
const findings = ref<Finding[] | null>(null)
const litLeds = computed(() => litStrips(project.value))
const screensOn = computed(() => poweredScreens(project.value))
const history = createHistory<Project>()
// Deleted parts leave the isolated set, new ones join it; the last one takes the view with it.
watch(() => project.value.nodes, (nodes, before) => {
  const cur = isolation.value
  if (!cur) return
  const next = followParts(cur, before, nodes)
  if (!next || next.size !== cur.size || [...next].some(id => !cur.has(id))) setIsolation(next ?? [])
})
// What stays bright, shared by the canvas, the zones and the notes.
const bright = computed(() => (isolation.value ? isolated(project.value, isolation.value) : undefined))
// Bumped on every history change so canUndo/canRedo stay reactive.
const rev = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
// True while the last change here was adopted from another tab; reset by any change made in this tab.
let adopted = false

function write() {
  clearTimeout(timer)
  timer = undefined
  try {
    // The id goes first: another tab reads it when the project arrives.
    setMakingRoom(localStorage, ID_KEY, slot.value, RECENT_KEY)
    setMakingRoom(localStorage, KEY, JSON.stringify(project.value), RECENT_KEY)
    const p = project.value
    if (recordable(p)) record(localStorage, RECENT_KEY, { id: slot.value, name: p.name, savedAt: Date.now(), project: p })
  }
  catch { /* storage blocked: keep working in memory */ }
  recent.value = listRecent()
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
  if (e.key === RECENT_KEY) recent.value = listRecent()
  if (e.key !== KEY || e.newValue === null || e.newValue === JSON.stringify(project.value)) return
  let next: Project
  try { next = parseProject(JSON.parse(e.newValue)) } catch { return }
  clearTimeout(timer)
  timer = undefined
  // A run of saves from the other tab is one undo step, so it does not push this tab's own history out.
  if (!adopted) {
    history.push(leaving())
    toast(L('Proje başka bir sekmede değiştirildi; bu sekme güncellendi. Önceki hâli "Geri Al" ile geri gelir.', 'The project was changed in another tab; this tab was updated. “Undo” brings the previous state back.'))
  }
  adopted = true
  slot.value = storedSlot() ?? slot.value
  project.value = next
  findings.value = null
  selection.value = {}
  isolation.value = null
  rev.value++
})

// A language switch translates an untouched example (no undo step) and writes the findings again: they are sentences.
watch(uiLang, () => {
  const next = relocalize(project.value, uiLang.value)
  if (next !== project.value) { project.value = next; rev.value++; save() }
  if (findings.value) findings.value = validate(next, uiLang.value)
})

function set(next: Project) {
  adopted = false
  project.value = paintBuses(next)
  findings.value = null
  rev.value++
  save()
}

/**
 * One history entry per call; `change` returns the same object to signal a no-op. `replaced`: another project takes the
 * place of this one, so nothing carries over by id.
 */
function commit(change: (p: Project) => Project, replaced = false) {
  const prev = project.value
  const changed = change(prev)
  if (changed === prev) return
  const next = replaced ? changed : carryBoards(prev, changed)
  history.push(leaving())
  set(replaced ? next : dropStaleCorners(prev, next))
}

/** `set`, for a project that may live in another slot: the one being left is written first, the new one at once. */
function goTo(next: Project, id: string) {
  if (id === slot.value) return set(next)
  write()
  slot.value = id
  selection.value = {}
  isolation.value = null
  set(next)
  write()
}

/** Puts another project on the canvas, one undo step away from this one. */
function replace(next: Project, id = newSlot()) {
  history.push(leaving())
  goTo(next, id)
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

/** Parts and notes the selection covers (a single part or note counts too). */
function picked() {
  const s = selection.value
  return { nodes: s.nodeIds ?? (s.nodeId ? [s.nodeId] : []), notes: s.noteIds ?? (s.noteId ? [s.noteId] : []) }
}
/** Selects these parts and notes: one item becomes a plain single selection. */
function pick(nodes: string[], notes: string[]) {
  const n = [...new Set(nodes)], m = [...new Set(notes)]
  selection.value = n.length + m.length > 1 ? { nodeIds: n, noteIds: m } : n[0] ? { nodeId: n[0] } : m[0] ? { noteId: m[0] } : {}
}

function insertClip(c: Clip, at: { x: number; y: number }) {
  let added: { nodeIds: string[]; noteIds: string[] } | undefined
  commit((p) => {
    const r = pasteClip(p, c, at)
    added = r
    return r.project
  })
  if (added) pick(added.nodeIds, added.noteIds)
}

export function useProject() {
  return {
    project, selection, paired, findings, litLeds, screensOn,
    canUndo: computed(() => (rev.value, history.canUndo())),
    canRedo: computed(() => (rev.value, history.canRedo())),
    addNode(device: string, x: number, y: number) {
      if (!Object.hasOwn(catalog, device)) return
      commit((p) => {
        const id = newNodeId(p)
        selection.value = { nodeId: id }
        return { ...p, nodes: [...p.nodes, landed(p, { id, device, x, y, rotation: 0 })] }
      })
    },
    moveNode: (id: string, x: number, y: number) => commit(p => mapNode(p, id, n => landed(p, { ...n, x, y }))),
    /** Plugs an MXP board onto a roboRIO with a free port. */
    mountNode: (id: string) => commit(p => mapNode(p, id, (n) => { const h = freeMxpHost(p, n); return h ? { ...n, ...mxpSeat(n, h) } : n })),
    /** Opens (true) or closes a gesture whose changes are one undo step. */
    gesture: (open: boolean) => open ? history.group() : history.end(),
    /** Takes back what the open gesture changed: no undo step stays behind. */
    cancelGesture() {
      const s = history.cancel()
      if (s) set(s)
    },
    // A plugged-in MXP board fits one way round only: it turns with its roboRIO.
    rotateNode: (id: string) => commit(p => mxpHost(p, id) ? p : mapNode(p, id, n => ({ ...n, rotation: ((n.rotation + 90) % 360) as Rotation }))),
    deleteSelection() {
      const { nodeId, wireId, zoneId, noteId, nodeIds, noteIds } = selection.value
      if (nodeIds || noteIds) commit(p => removeGroup(p, nodeIds ?? [], noteIds ?? []))
      // A splice connector that joins two wires of one kind leaves one wire behind.
      else if (nodeId) commit(p => removeJoining(p, nodeId))
      else if (wireId) commit(p => ({ ...p, wires: p.wires.filter(w => w.id !== wireId) }))
      else if (zoneId) commit(p => removeZone(p, zoneId))
      else if (noteId) commit(p => removeNote(p, noteId))
      selection.value = {}
    },
    /** Adds the wire (and its pair) and selects it, so the inspector shows its gauge and colour and its handles show. */
    connect(from: PortRef, to: PortRef, waypoints: [number, number][] = [], style?: { awg: number; color: string }, virtual = false) {
      const before = project.value.wires.length
      commit((p) => {
        const next = addWire(p, from, to, paired.value, waypoints, style)
        return virtual ? virtualizeNew(p, next) : next
      })
      const added = project.value.wires[before]
      if (added) selection.value = { wireId: added.id }
    },
    /**
     * Cuts a wire where `at` (canvas px) is and puts a WAGO 221 on the cut: one undo step. `routeOf` gives a wire's drawn
     * route. `pair` splices the +/- or CANH/CANL partner too (two connectors). With `from`, a wire from that pin to the
     * connector's free port (the corners drawn so far) is added in the same step; with `move`, that end of an existing
     * wire is plugged into it instead. Returns the connector's id and free
     * port, or undefined (with a toast) when the wire cannot be spliced.
     */
    splice(wireId: string, routeOf: (id: string) => Pt[] | undefined, at: Pt, opts: { pair?: boolean; from?: PortRef; corners?: [number, number][]; virtual?: boolean; move?: { id: string; end: 'from' | 'to' } } = {}): { nodeId: string; free: string; style: { awg: number; color: string } } | undefined {
      const line = routeOf(wireId)
      const why = !line ? L('Kablo henüz çizilmedi.', 'The wire is not drawn yet.') : spliceRefusal(project.value, wireId, uiLang.value)
      if (why || !line) { toast(why!, { variant: 'destructive' }); return undefined }
      let out: { nodeId: string; free: string; style: { awg: number; color: string } } | undefined
      let wireSel: string | undefined
      commit((p) => {
        const pairs = opts.pair ? splicePair(p, wireId, routeOf, at) : undefined
        if (opts.pair && !pairs) return p
        const { move } = opts
        const one = move ? spliceEnd(p, move.id, move.end, wireId, line, at) : pairs ? undefined : spliceWire(p, wireId, line, at)
        const next = pairs?.project ?? one?.project
        if (!next) return p
        out = { nodeId: pairs?.nodeIds[0] ?? one!.nodeId, free: one?.free ?? 'p2', style: one?.style ?? { awg: 12, color: 'red' } }
        if (move) wireSel = move.id
        if (!opts.from) return next
        const joined = addWire(next, opts.from, [out.nodeId, out.free], paired.value, opts.corners)
        wireSel = joined.wires.at(-1)?.id
        return opts.virtual ? virtualizeNew(next, joined) : joined
      })
      if (!out) return undefined
      selection.value = wireSel ? { wireId: wireSel } : { nodeId: out.nodeId }
      return out
    },
    /** Plugs one end of a wire into another pin (one undo step; nothing when the pins cannot be joined). */
    reconnect(id: string, end: 'from' | 'to', to: PortRef) {
      commit(p => moveEnd(p, id, end, to) ?? p)
      selection.value = { wireId: id }
    },
    patchNode: (id: string, patch: Partial<Omit<ProjectNode, 'id' | 'device'>>) => commit(p => mapNode(p, id, n => ({ ...n, ...patch }))),
    patchWire: (id: string, patch: Partial<Omit<Wire, 'id' | 'from' | 'to'>>) => commit((p0) => {
      // A colour picked on a CAN H wire recolours its whole bus.
      const p = (patch.color !== undefined && recolorBus(p0, id, patch.color)) || p0
      const old = p.wires.find(w => w.id === id)
      const next = old && { ...old, ...patch }
      return !old || !next || unchanged(old, next) ? p : { ...p, wires: p.wires.map(w => w === old ? next : w) }
    }),
    /** The same supply current limit on every one of these motor controllers (one undo step); undefined goes back to the default. */
    setSupplyAmps: (ids: string[], amps: number | undefined) => commit(p => ids.reduce((q, id) => mapNode(q, id, n => ({ ...n, supplyAmps: amps })), p)),
    setBattery: (battery: BatteryModel) => commit(p => (p.battery && unchanged(p.battery, battery) ? p : { ...p, battery })),
    setVirtual: (ids: string[], on: boolean) => commit(p => setVirtual(p, ids, on)),
    /** Every wire leaving these parts (one end inside, one outside) becomes virtual, or normal again: one undo step. */
    setOutgoingVirtual: (nodeIds: string[], on: boolean) => commit(p => setVirtual(p, outgoingWires(p, nodeIds).map(w => w.id), on)),
    addZone(z: Omit<Zone, 'id'>) {
      commit((p) => {
        const next = addZone(p, z, uiLang.value)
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
    /** A note left without text goes away, and its creation with it: undo must not bring back an empty box. */
    discardNote(id: string) {
      const before = history.peek()
      if (before && !before.notes?.some(n => n.id === id)) { history.drop(); set(before) }
      else commit(p => removeNote(p, id))
      if (selection.value.noteId === id) selection.value = {}
    },
    setSlot: (nodeId: string, slotId: string, amps: number | undefined) => commit(p => mapNode(p, nodeId, (n) => {
      if (n.slots?.[slotId] === amps) return n
      const { [slotId]: _drop, ...rest } = n.slots ?? {}
      return { ...n, slots: amps === undefined ? rest : { ...rest, [slotId]: amps } }
    })),
    undo() {
      const s = history.undo(leaving())
      if (s) { goTo(s, slotOf.get(s) ?? slot.value); selection.value = {} }
    },
    redo() {
      const s = history.redo(leaving())
      if (s) { goTo(s, slotOf.get(s) ?? slot.value); selection.value = {} }
    },
    /** True once something was copied here (the menu offers Paste then). */
    canPaste: () => clipboard !== undefined,
    runValidation() { findings.value = validate(project.value, uiLang.value) },
    /** Recommended fuses in every wired, empty channel (one undo step); validation reruns if it had run. */
    suggestFuses() {
      const had = findings.value !== null
      commit(suggestFuses)
      if (had) findings.value = validate(project.value, uiLang.value)
    },
    renameProject: (name: string) => {
      const next = name.trim().slice(0, 60) || L('Yeni proje', 'New project')
      commit(p => next === p.name ? p : { ...p, name: next })
    },
    /** Replaces the project with a blank one, or with `start()` (e.g. the swerve example). */
    newProject(start: () => Project = () => emptyProject(uiLang.value)) { replace(start()) },
    importJson(text: string) {
      try {
        replace(parseProject(JSON.parse(text), uiLang.value))
      } catch (e) {
        toast(e instanceof SyntaxError ? L('Dosya geçerli bir JSON değil.', 'The file is not valid JSON.') : (e as Error).message, { variant: 'destructive' })
      }
    },
    exportJson: () => JSON.stringify(project.value, null, 2),
    /** The kept projects other than the open one, newest first. */
    recents: computed(() => recent.value.filter(e => e.id !== slot.value)),
    openRecent(id: string) {
      // Read before the flush: with a full list it may push this very entry out.
      const e = listRecent().find(e => e.id === id)
      if (e) replace(e.project, e.id)
    },
    removeRecent(id: string) {
      try { writeRecent(localStorage, RECENT_KEY, remove(listRecent(), id)) } catch { /* storage blocked */ }
      recent.value = listRecent()
    },
    /** Saves now; true when replacing the open project loses nothing (it is in the list, or not worth listing). */
    keepCurrent(): boolean {
      write()
      const p = project.value
      if (!recordable(p)) return true
      const text = JSON.stringify(p)
      return recent.value.some(e => e.id === slot.value && JSON.stringify(e.project) === text)
    },
    picked,
    pick,
    isolation,
    bright,
    exitIsolation: () => { isolation.value = null },
    /** Isolates the selected parts (a selected zone: the parts in it). False when the selection has none. */
    isolateSelection(): boolean {
      const zone = selection.value.zoneId
      const ids = zone ? nodesInZone(project.value, zone) : picked().nodes
      if (ids.length) setIsolation(ids)
      return ids.length > 0
    },
    /** The `I` key: isolates the selection, or leaves when there is nothing to isolate or it is isolated already. */
    toggleIsolation() {
      const zone = selection.value.zoneId
      const ids = zone ? nodesInZone(project.value, zone) : picked().nodes
      const cur = isolation.value
      if (!ids.length || (cur && cur.size === ids.length && ids.every(id => cur.has(id)))) isolation.value = null
      else setIsolation(ids)
    },
    /** Shift+click while isolated: the part joins or leaves the set, and the selection shows the set. */
    toggleIsolated(id: string) {
      const next = new Set(isolation.value)
      if (!next.delete(id)) next.add(id)
      setIsolation(next)
      pick([...next], [])
    },
    /** Adds the items to the selection, or takes them out when every one of them is already in it. */
    toggle(nodes: string[], notes: string[] = []) {
      const cur = picked()
      const all = nodes.every(id => cur.nodes.includes(id)) && notes.every(id => cur.notes.includes(id))
      if (all) pick(cur.nodes.filter(id => !nodes.includes(id)), cur.notes.filter(id => !notes.includes(id)))
      else pick([...cur.nodes, ...nodes], [...cur.notes, ...notes])
    },
    /** Moves the selected parts and notes by whole cells (one undo step). */
    nudge(dx: number, dy: number) {
      const { nodes, notes } = picked()
      commit(p => moveGroup(p, nodes, notes, dx, dy))
    },
    moveGroup: (nodes: string[], notes: string[], dx: number, dy: number) => commit(p => moveGroup(p, nodes, notes, dx, dy)),
    align: (mode: Align) => commit(p => alignGroup(p, picked().nodes, picked().notes, mode)),
    distribute: (axis: 'x' | 'y') => commit(p => distributeGroup(p, picked().nodes, picked().notes, axis)),
    /**
     * Copies the selected parts, their wires and notes: kept in memory, and written to the system clipboard when the
     * browser allows it (so another tab can paste it). False when nothing is selected.
     */
    copySelection(): boolean {
      const { nodes, notes } = picked()
      if (!nodes.length && !notes.length) return false
      clipboard = copyGroup(project.value, nodes, notes)
      navigator.clipboard?.writeText(JSON.stringify(clipboard)).catch(() => { /* not allowed: the in-memory copy still pastes here */ })
      return true
    },
    /**
     * Pastes clipboard text when it is a copied selection (validated like an opened file; anything else is ignored), else
     * the in-memory copy. `at` is the cell the copy centres on; without it the copy lands next to the original.
     */
    paste(text: string | undefined, at?: { x: number; y: number }): boolean {
      let c = clipboard
      if (text && text.length < CLIP_TEXT_MAX) {
        try { c = parseClip(JSON.parse(text)) } catch { /* not a copied selection */ }
      }
      if (!c) return false
      const b = clipBounds(c)
      insertClip(c, at ? { x: at.x - b.w / 2, y: at.y - b.h / 2 } : { x: b.x + 2, y: b.y + 2 })
      return true
    },
    /** A copy of the selection right next to it, leaving the clipboard alone. */
    duplicate() {
      const { nodes, notes } = picked()
      if (!nodes.length && !notes.length) return
      const c = copyGroup(project.value, nodes, notes)
      const b = clipBounds(c)
      insertClip(c, { x: b.x + 2, y: b.y + 2 })
    },
  }
}
