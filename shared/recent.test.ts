import { expect, test } from 'bun:test'
import { swerveRobot } from './engine/fixtures'
import { emptyProject } from './project'
import type { Project } from './project'
import { RECENT_MAX, ago, parseRecent, record, recordable, remove, setMakingRoom, upsert } from './recent'
import type { RecentEntry } from './recent'

const proj = (name: string, x = 0): Project => ({ ...emptyProject(), name, nodes: [{ id: 'a', device: 'rsl', x, y: 0, rotation: 0 }] })
const entry = (id: string, x = Number(id), name = 'Yeni proje'): RecentEntry => ({ id, name, savedAt: x, project: proj(name, x) })
const ids = (l: RecentEntry[]) => l.map(e => e.id)

/** A store that holds at most `limit` characters, like a full localStorage. */
const fake = (limit = Infinity) => {
  const m = new Map<string, string>()
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem(k: string, v: string) {
      const used = [...m].reduce((n, [key, value]) => n + (key === k ? 0 : value.length), 0)
      if (used + v.length > limit) throw new Error('QuotaExceededError')
      m.set(k, v)
    },
  }
}
const stored = (s: ReturnType<typeof fake>) => parseRecent(JSON.parse(s.m.get('r') ?? '[]'))

test('upsert puts the entry first, replaces its id and keeps at most 8', () => {
  let list: RecentEntry[] = []
  for (let i = 1; i <= 9; i++) list = upsert(list, entry(String(i)))
  expect(list).toHaveLength(RECENT_MAX)
  expect(ids(list)).toEqual(['9', '8', '7', '6', '5', '4', '3', '2'])
  list = upsert(list, { ...entry('5'), name: 'Renamed', project: proj('Renamed') })
  expect(ids(list)).toEqual(['5', '9', '8', '7', '6', '4', '3', '2'])
  expect(list[0]!.name).toBe('Renamed')
})

test('same name stays apart; identical content is listed once', () => {
  const two = upsert([entry('1')], entry('2'))
  expect(two).toHaveLength(2)
  expect(ids(upsert(two, { ...entry('1'), id: '3' }))).toEqual(['3', '2'])
})

test('remove takes only that entry', () => {
  expect(ids(remove([entry('1'), entry('2')], '1'))).toEqual(['2'])
})

test('parseRecent drops broken entries instead of throwing', () => {
  const good = entry('1')
  expect(parseRecent(null)).toEqual([])
  expect(parseRecent({})).toEqual([])
  expect(parseRecent([good, null, 3, { ...good, id: 5 }, { ...good, id: '2', savedAt: 'x' }, { ...good, id: '3', project: { version: 9 } }])).toEqual([good])
})

test('empty projects and untouched examples are not recorded', () => {
  expect(recordable(emptyProject('en'))).toBe(false)
  expect(recordable({ ...emptyProject(), name: 'Named' })).toBe(false)
  expect(recordable({ ...emptyProject(), notes: [{ id: 'n', text: 'x', x: 0, y: 0, w: 8, h: 4 }] })).toBe(true)
  expect(recordable(swerveRobot('tr'))).toBe(false)
  expect(recordable(swerveRobot('en'))).toBe(false)
  expect(recordable({ ...swerveRobot('en'), name: 'Ours' })).toBe(true)
})

test('record drops the oldest entries when storage is full, and never throws', () => {
  const size = JSON.stringify([entry('1')]).length
  const s = fake(size * 3 + 10)
  for (let i = 1; i <= 6; i++) record(s, 'r', entry(String(i)))
  expect(ids(stored(s))).toEqual(['6', '5', '4'])
  const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  expect(() => record(blocked, 'r', entry('1'))).not.toThrow()
})

test('the project save wins over recents when storage is full', () => {
  const size = JSON.stringify([entry('1')]).length
  const s = fake(size * 3)
  record(s, 'r', entry('1'))
  record(s, 'r', entry('2'))
  expect(setMakingRoom(s, 'p', 'x'.repeat(size * 2), 'r')).toBe(true)
  expect(ids(stored(s))).toEqual(['2'])
  expect(setMakingRoom(s, 'p', 'x'.repeat(size * 9), 'r')).toBe(false)
})

test('a store that reads but takes nothing does not loop', () => {
  const s = fake()
  record(s, 'r', entry('1'))
  s.setItem = () => { throw new Error('QuotaExceededError') }
  expect(setMakingRoom(s, 'p', 'x', 'r')).toBe(false)
  expect(ids(stored(s))).toEqual(['1'])
})

test('relative time', () => {
  const now = 1_000_000_000_000
  expect(ago(now - 2 * 3_600_000, now, 'en')).toBe('2 hr. ago')
  expect(ago(now - 2 * 3_600_000, now, 'tr')).toBe('2 sa. önce')
  expect(ago(now - 5 * 60_000, now, 'en')).toBe('5 min. ago')
  expect(ago(now - 3 * 86_400_000, now, 'en')).toBe('3 days ago')
  expect(ago(now - 10_000, now, 'en')).toBe('this minute')
})
