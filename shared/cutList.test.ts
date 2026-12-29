import { expect, test } from 'bun:test'
import { BUILTINS } from './builtins'
import { cutList, cutListCsv } from './cutList'
import { competitionRobot, kitbotRobot, mechanismRobot } from './engine/guideSchematics'
import { emptyProject } from './project'

test('kitbot: every wire once; the battery lead measured by hand; studs counted', () => {
  const p = kitbotRobot('en')
  const list = cutList(p, new Map(), 'en')
  // Battery + (26.2, 48) to breaker BATT (34.6, 41.46): 14.94 cells x 8 mm + 100 mm of slack.
  const lead = list.rows.find(r => r.fromId === 'bat' && r.toId === 'brk')!
  expect(lead.mm).toBeCloseTo(14.94 * 8 + 100, 5)
  expect(lead).toMatchObject({ awg: 6, rings: 1 })
  expect(list.wagos).toEqual([])
  expect(cutList(mechanismRobot('en'), new Map(), 'en').wagos).toEqual([{ name: 'WAGO 221-412 Splicing Connector', count: 1 }])
  // Two main breaker studs; no other part on the kitbot has any.
  expect(list.rings).toBe(2)
  expect(cutListCsv(list, 'metric', 'en').split('\r\n')[0]).toBe('\uFEFFFrom,To,Colour,AWG,Cut length (cm),Ring terminals')
})

test('each wire of every builtin has one row, virtual wires and cables too; empty is empty', () => {
  for (const make of BUILTINS) {
    const p = make('tr')
    expect(cutList(p).rows.map(r => r.id).sort()).toEqual(p.wires.map(w => w.id).sort())
  }
  const comp = cutList(competitionRobot('en'), new Map(), 'en')
  expect(comp.cables).toBeGreaterThan(0)
  expect(comp.groups.reduce((s, g) => s + g.count, 0) + comp.cables).toBe(comp.rows.length)
  expect(cutList(emptyProject('en'))).toEqual({ rows: [], groups: [], wagos: [], rings: 0, cables: 0 })
})
