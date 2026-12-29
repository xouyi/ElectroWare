import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { catalog } from './catalog'
import { swerveRobot } from './engine/fixtures'
import { competitionRobot, kitbotRobot, mechanismRobot, pneumaticRobot, virtualRobot } from './engine/guideSchematics'
import { systemcoreRobot } from './engine/systemcoreFixtures'
import { nodeBox, nodesInZone } from './project'
import type { Project } from './project'
import { routeAll } from './routeAll'
import { checklist, sheetProjects, sheetRows } from './sheets'

const ROBOTS = [competitionRobot('en'), virtualRobot('en'), mechanismRobot('en'), pneumaticRobot('en'), swerveRobot('en'), systemcoreRobot('en')]
const role = (p: Project, id: string) => catalog[p.nodes.find(n => n.id === id)!.device]!.role

test('page order and titles, zoned and unzoned', () => {
  expect(sheetProjects(competitionRobot('en'), 'en').map(s => [s.kind, s.title])).toEqual([
    ['overview', 'Overview'], ['zone', 'Drivetrain'], ['zone', 'Shooter'], ['zone', 'Arm'], ['zone', 'Intake'], ['zone', 'Lights'],
    ['core', 'Core power and control'], ['checklist', 'Electrical checklist'],
  ])
  expect(sheetProjects(kitbotRobot('tr'), 'tr').map(s => s.title)).toEqual(['Genel görünüm', 'Ana güç ve kontrol', 'Elektrik kontrol listesi'])
})

test('a zone page holds the zone, the hubs and the regulator feeding it, nothing else', () => {
  const p = competitionRobot('en')
  const arm = sheetProjects(p, 'en').find(s => s.title === 'Arm')!
  const zone = nodesInZone(p, p.zones!.find(z => z.name === 'Arm')!.id)
  expect(arm.project!.nodes.map(n => n.id).sort()).toEqual([...zone, 'pdh', 'sc'].sort())
  const shooter = sheetProjects(p, 'en').find(s => s.title === 'Shooter')!
  expect(shooter.project!.nodes.map(n => n.id)).toContain('vrm')
  expect(shooter.project!.nodes.map(n => n.id)).not.toContain('pg')
})

describe.each(ROBOTS.map(p => [p.name, p] as const))('%s', (_, p) => {
  const before = structuredClone(p)
  const sheets = sheetProjects(p, 'en')
  const pages = sheets.filter(s => s.project)

  test('the input project is not changed', () => expect(p).toEqual(before))

  test('wires with both ends on a page are drawn and routed, the others are stubs', () => {
    for (const s of pages) {
      const on = new Set(s.project!.nodes.map(n => n.id))
      const routes = routeAll(s.project!)
      for (const w of s.project!.wires) {
        const both = on.has(w.from[0]) && on.has(w.to[0])
        expect(!!w.virtual).toBe(!both)
        expect(routes.has(w.id)).toBe(both)
      }
      expect(s.stubs!.map(x => x.wire.id).sort()).toEqual(s.project!.wires.filter(w => w.virtual).map(w => w.id).sort())
      for (const x of s.stubs!) expect(x.text.startsWith('→ ') && x.text !== '→ ?').toBe(true)
    }
  })

  test('parts on a page do not overlap', () => {
    for (const s of pages) {
      const boxes = s.project!.nodes.map(nodeBox)
      const hits = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))
      expect(hits).toEqual([])
    }
  })

  test('every wire is on a page: its zones’ pages, else core (hub to hub included)', () => {
    const zoned = new Set((p.zones ?? []).flatMap(z => nodesInZone(p, z.id)))
    for (const w of p.wires) {
      for (const z of p.zones ?? []) {
        const ids = nodesInZone(p, z.id)
        if (ids.includes(w.from[0]) || ids.includes(w.to[0])) expect(sheets.find(s => s.project?.zones?.[0]?.id === z.id)!.wires).toContain(w.id)
      }
      const core = sheets.find(s => s.kind === 'core')?.wires ?? []
      if (!zoned.has(w.from[0]) && !zoned.has(w.to[0])) expect(core).toContain(w.id)
      expect(pages.some(s => s.wires!.includes(w.id))).toBe(true)
    }
  })

  test('the table names every wire of its page once', () => {
    for (const s of pages) expect(sheetRows(p, s.wires!, routeAll(p), 'en').map(r => r.id).sort()).toEqual([...s.wires!].sort())
  })

  test('checklist: one line per used PD channel', () => {
    const used = new Set(p.wires.flatMap(w => [w.from, w.to]).filter(r => role(p, r[0]) === 'pd' && /^ch\d+_pos$/.test(r[1])).map(r => r[1]))
    expect(checklist(p, 'en').find(g => g.title === 'Power distribution channels')!.items).toHaveLength(used.size)
  })
})

test('a virtual wire between two parts of one page is drawn there', () => {
  const p = competitionRobot('en')
  const feed = p.wires.find(w => w.virtual && w.from[0] === 'pdh' && w.to[0] === 'fxs')!
  const arm = sheetProjects(p, 'en').find(s => s.title === 'Arm')!
  expect(arm.project!.wires.find(w => w.id === feed.id)!.virtual).toBeUndefined()
  expect(routeAll(arm.project!).get(feed.id)!.length).toBeGreaterThan(1)
})

test('checklist details: CAN chain, sensor pins, LED supply, engine rule numbers only', () => {
  const text = checklist(competitionRobot('en'), 'en').flatMap(g => g.items).join('\n')
  expect(text).toMatch(/Systemcore → Gyro → /)
  expect(text).toContain('Termination points: Systemcore, PDH')
  expect(text).toContain('MZ80 · Systemcore IO4 S')
  expect(text).toMatch(/LED strip · supply: CANdle /)
  const dir = new URL('./engine/rules/', import.meta.url)
  const rules = readdirSync(dir).map(f => readFileSync(new URL(f, dir), 'utf8')).join('')
  const cited = [...ROBOTS].flatMap(p => checklist(p, 'en').flatMap(g => g.items).join(' ').match(/R\d{3}/g) ?? [])
  expect(cited.length).toBeGreaterThan(0)
  for (const r of cited) expect(rules).toContain(`'${r}'`)
})
