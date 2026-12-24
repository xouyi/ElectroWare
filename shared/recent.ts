// Projects kept besides the open one: a short list in localStorage, newest first. Pure: the caller passes the store.
import { isBuiltin } from './builtins'
import type { Lang } from './i18n'
import { parseProject } from './project'
import type { Project } from './project'

export const RECENT_MAX = 8

/** `id` names the project's slot; it is not part of the Project JSON, so files and links do not carry it. */
export interface RecentEntry { id: string; name: string; savedAt: number; project: Project }

type Store = Pick<Storage, 'getItem' | 'setItem'>

/** Nothing on the canvas. */
export const isBlank = (p: Project) => !(p.nodes.length || p.wires.length || p.zones?.length || p.notes?.length)

/** Worth keeping: something is drawn, and it is not just a shipped example. */
export const recordable = (p: Project) => !isBlank(p) && !isBuiltin(p)

/** Puts `entry` first. An identical drawing under another id (the same file or link opened twice) is not listed again. */
export function upsert(list: RecentEntry[], entry: RecentEntry): RecentEntry[] {
  const same = JSON.stringify(entry.project)
  return [entry, ...list.filter(e => e.id !== entry.id && JSON.stringify(e.project) !== same)].slice(0, RECENT_MAX)
}

export const remove = (list: RecentEntry[], id: string) => list.filter(e => e.id !== id)

export function parseRecent(input: unknown): RecentEntry[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((e) => {
    try {
      if (typeof e?.id !== 'string' || !Number.isFinite(e.savedAt)) return []
      const project = parseProject(e.project)
      return [{ id: e.id, name: project.name, savedAt: e.savedAt as number, project }]
    }
    catch { return [] }
  }).slice(0, RECENT_MAX)
}

export function readRecent(store: Store, key: string): RecentEntry[] {
  try { return parseRecent(JSON.parse(store.getItem(key) ?? '[]')) } catch { return [] }
}

/** Stores the list, giving up the oldest entries until it fits. False when the store takes nothing: it keeps what it had. */
export function writeRecent(store: Store, key: string, list: RecentEntry[]): boolean {
  for (let n = list.length; n >= 0; n--) {
    try { store.setItem(key, JSON.stringify(list.slice(0, n))); return true } catch { /* full or blocked */ }
  }
  return false
}

export const record = (store: Store, key: string, entry: RecentEntry) => writeRecent(store, key, upsert(readRecent(store, key), entry))

/** `setItem` that makes room by giving up recent entries: the open project matters more. False when it still fails. */
export function setMakingRoom(store: Store, key: string, value: string, recentKey: string): boolean {
  for (;;) {
    try { store.setItem(key, value); return true }
    catch {
      const list = readRecent(store, recentKey)
      if (!list.length || !writeRecent(store, recentKey, list.slice(0, -1))) return false
    }
  }
}

/** "2 hr. ago" / "2 sa. önce". */
export function ago(then: number, now: number, lang: Lang): string {
  const min = Math.floor(Math.max(0, now - then) / 60_000)
  const [n, unit] = min < 60 ? [min, 'minute'] as const : min < 1440 ? [Math.floor(min / 60), 'hour'] as const : [Math.floor(min / 1440), 'day'] as const
  return new Intl.RelativeTimeFormat(lang, { numeric: n ? 'always' : 'auto', style: 'short' }).format(-n, unit)
}
