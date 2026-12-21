export interface History<T> {
  /** Records the state before a change; clears redo. */
  push(s: T): void
  undo(current: T): T | undefined
  redo(current: T): T | undefined
  canUndo(): boolean
  canRedo(): boolean
}

export function createHistory<T>(limit = 100): History<T> {
  const past: T[] = []
  let future: T[] = []
  return {
    push(s) {
      past.push(s)
      if (past.length > limit) past.shift()
      future = []
    },
    undo(current) {
      const s = past.pop()
      if (s !== undefined) future.push(current)
      return s
    },
    redo(current) {
      const s = future.pop()
      if (s !== undefined) past.push(current)
      return s
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  }
}
