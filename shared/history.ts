export interface History<T> {
  /** Records the state before a change; clears redo. */
  push(s: T): void
  undo(current: T): T | undefined
  redo(current: T): T | undefined
  canUndo(): boolean
  /** The last recorded state. */
  peek(): T | undefined
  /** Forgets the last recorded state, for a change that turned out to be nothing. */
  drop(): void
  canRedo(): boolean
  /** Until end(), only the first push is recorded: several changes of one gesture are one undo step. */
  group(): void
  end(): void
  /** Ends the group and forgets its step, redo as before it; returns the state to restore when one was recorded. */
  cancel(): T | undefined
}

export function createHistory<T>(limit = 100): History<T> {
  const past: T[] = []
  let future: T[] = []
  // undefined: no group open; false: open, nothing recorded yet.
  let grouped: boolean | undefined
  let redoBefore: T[] = []
  return {
    group: () => { grouped = false; redoBefore = future },
    end: () => { grouped = undefined },
    cancel() {
      const recorded = grouped
      grouped = undefined
      if (!recorded) return undefined
      future = redoBefore
      return past.pop()
    },
    push(s) {
      if (grouped) return
      if (grouped === false) grouped = true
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
    peek: () => past.at(-1),
    drop: () => { past.pop() },
    canRedo: () => future.length > 0,
  }
}
