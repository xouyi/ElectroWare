import { describe, expect, test } from 'bun:test'
import { createHistory } from './history'

describe('createHistory', () => {
  test('undo and redo walk the pushed states', () => {
    const h = createHistory<number>()
    h.push(1); h.push(2); h.push(3) // current is 4
    expect(h.undo(4)).toBe(3)
    expect(h.undo(3)).toBe(2)
    expect(h.redo(2)).toBe(3)
    expect(h.canUndo()).toBe(true)
    expect(h.canRedo()).toBe(true)
    expect(h.redo(3)).toBe(4)
    expect(h.redo(4)).toBeUndefined()
    expect(h.canRedo()).toBe(false)
  })
  test('push after undo clears redo', () => {
    const h = createHistory<number>()
    h.push(1)
    h.undo(2)
    expect(h.canRedo()).toBe(true)
    h.push(5)
    expect(h.canRedo()).toBe(false)
  })
  test('drops the oldest entry past the limit', () => {
    const h = createHistory<number>(2)
    h.push(1); h.push(2); h.push(3)
    expect(h.undo(4)).toBe(3)
    expect(h.undo(3)).toBe(2)
    expect(h.canUndo()).toBe(false)
    expect(h.undo(2)).toBeUndefined()
  })
})

test('drop forgets the last recorded state without offering it as redo', () => {
  const h = createHistory<number>()
  h.push(1)
  h.push(2)
  expect(h.peek()).toBe(2)
  h.drop()
  expect(h.undo(3)).toBe(1)
  expect(h.canUndo()).toBe(false)
})

test('a group records one undo step: the state before its first change', () => {
  const h = createHistory<number>()
  h.group()
  h.push(1)
  h.push(2)
  h.end()
  expect(h.undo(3)).toBe(1)
  expect(h.canUndo()).toBe(false)
  h.push(4)
  h.push(5)
  expect(h.undo(6)).toBe(5)
})

test('cancelling a group forgets its step and keeps redo as it was', () => {
  const h = createHistory<number>()
  h.push(1)
  h.undo(2)
  h.group()
  h.push(1)
  expect(h.cancel()).toBe(1)
  expect(h.canUndo()).toBe(false)
  expect(h.redo(1)).toBe(2)
  // Nothing was recorded: nothing to restore, history untouched.
  h.group()
  expect(h.cancel()).toBeUndefined()
  expect(h.canUndo()).toBe(true)
  expect(h.cancel()).toBeUndefined()
})
