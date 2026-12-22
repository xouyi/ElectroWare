// The product was called "Novatron Sim" before it became ElectroWare: saved projects live under the old key prefix.
export const STORAGE_PREFIX = 'electroware:'
const OLD_PREFIX = 'novatron-sim:'

interface KeyValueStore { length: number; key(i: number): string | null; getItem(k: string): string | null; setItem(k: string, v: string): void }

/**
 * Copies every old-prefix entry to the new prefix when the new key is absent; the old entries stay in place. A
 * `<key>:backup` moves only together with its `<key>`: next to a project already saved under the new prefix, an old
 * backup would pose as that project's backup.
 */
export function migrateStorage(store: KeyValueStore): void {
  try {
    const old: string[] = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k?.startsWith(OLD_PREFIX)) old.push(k)
    }
    const had = (k: string) => store.getItem(STORAGE_PREFIX + k.slice(OLD_PREFIX.length)) !== null
    const skip = new Set(old.filter(k => had(k) || (k.endsWith(':backup') && had(k.slice(0, -':backup'.length)))))
    for (const k of old) {
      const v = store.getItem(k)
      if (v !== null && !skip.has(k)) store.setItem(STORAGE_PREFIX + k.slice(OLD_PREFIX.length), v)
    }
  }
  catch { /* storage blocked: nothing to migrate */ }
}
