import { expect, test } from 'bun:test'
import { referenceRobot, subsystemRobot, swerveRobot } from './fixtures'
import { competitionRobot, kitbotRobot, mechanismRobot, swervePairRobot } from './guideSchematics'
import { suggestFuses } from './fuses'
import { validate } from './validate'
import type { Project } from '../project'

const bare = (p: Project): Project => ({ ...p, nodes: p.nodes.map(({ slots: _s, ...n }) => n) })
const FUSE_RULES = new Set(['R615 (2026)', 'R617 (2026)', 'R619 (2026)', 'R620 (2026)', 'R621 (2026)', 'R622 (2026)'])

test.each([['reference', referenceRobot], ['swerve', swerveRobot], ['subsystem', subsystemRobot], ['kitbot', kitbotRobot], ['swerve pair', swervePairRobot], ['mechanism', mechanismRobot], ['competition', competitionRobot]])(
  '%s: every wired channel gets a fuse the rules accept',
  (_, make) => {
    const p = suggestFuses(bare(make()))
    const bad = validate(p).filter(f => FUSE_RULES.has(f.rule) || f.message.includes('sigortası takılı değil'))
    expect(bad).toEqual([])
  },
)

test('a fuse the user set is never changed, and nothing to do returns the same project', () => {
  const p0 = swerveRobot()
  const p = { ...p0, nodes: p0.nodes.map(n => (n.device === 'pdh' ? { ...n, slots: { ...n.slots, ch00: 30 } } : n)) }
  const q = suggestFuses(p)
  expect(q.nodes.find(n => n.device === 'pdh')!.slots!.ch00).toBe(30)
  const s = swerveRobot()
  expect(suggestFuses(s)).toBe(s)
})
