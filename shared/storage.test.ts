import { expect, test } from 'bun:test'
import { migrateStorage } from './storage'

const fake = (init: Record<string, string>) => {
  const m = new Map(Object.entries(init))
  return { m, get length() { return m.size }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

test('old keys are copied once, kept, and never overwrite new ones', () => {
  const s = fake({ 'novatron-sim:project': 'A', 'novatron-sim:guide': 'G', 'electroware:guide': 'NEW', 'elfui-theme': 'nova' })
  migrateStorage(s)
  expect(s.m.get('electroware:project')).toBe('A')
  expect(s.m.get('electroware:guide')).toBe('NEW')
  expect(s.m.get('novatron-sim:project')).toBe('A')
  expect(s.m.get('elfui-theme')).toBe('nova')
  s.m.set('electroware:project', 'B')
  migrateStorage(s)
  expect(s.m.get('electroware:project')).toBe('B')
})

test('an old backup is not copied next to a project already saved under the new prefix', () => {
  const s = fake({ 'novatron-sim:project': 'OLD', 'novatron-sim:project:backup': 'OLDBAK', 'electroware:project': 'NEW' })
  migrateStorage(s)
  expect(s.m.get('electroware:project')).toBe('NEW')
  expect(s.m.has('electroware:project:backup')).toBe(false)
})

test('an old backup moves along with its old project', () => {
  const s = fake({ 'novatron-sim:project': 'OLD', 'novatron-sim:project:backup': 'OLDBAK' })
  migrateStorage(s)
  expect(s.m.get('electroware:project:backup')).toBe('OLDBAK')
})
