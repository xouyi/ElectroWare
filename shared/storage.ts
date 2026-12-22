// The product was called "Novatron Sim" before it became Electroware: saved projects live under the old key prefix.
export const STORAGE_PREFIX = 'electroware:'
const OLD_PREFIX = 'novatron-sim:'

interface KeyValueStore { length: number; key(i: number): string | null; getItem(k: string): string | null; setItem(k: string, v: string): void }

/** Copies every old-prefix entry to the new prefix when the new key is absent; the old entries stay in place. */
export function migrateStorage(store: KeyValueStore): void {
  try {
    const old: string[] = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k?.startsWith(OLD_PREFIX)) old.push(k)
    }
    for (const k of old) {
      const next = STORAGE_PREFIX + k.slice(OLD_PREFIX.length)
      const v = store.getItem(k)
      if (v !== null && store.getItem(next) === null) store.setItem(next, v)
    }
  }
  catch { /* storage blocked: nothing to migrate */ }
}
