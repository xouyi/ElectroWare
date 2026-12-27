import { expect, test } from 'bun:test'
import { budget } from './budget'
import { competitionRobot } from './engine/guideSchematics'
import { emptyProject } from './project'

test('competition robot: known draws, motor channels and the breaker sum, checked by hand', () => {
  const b = budget(competitionRobot('en'), 'en')
  const row = (channel: string) => b.rows.find(r => r.channel === channel)!
  expect(row('CH10')).toMatchObject({ amps: 40, limited: true, draw: undefined, flags: [] })
  expect(row('CH21')).toMatchObject({ amps: 10, draw: 10, upper: true, flags: [] }) // radio, R617
  expect(row('CH22')).toMatchObject({ amps: 10, draw: undefined, partial: true, flags: [] }) // VRM: 20 A is not a draw
  expect(row('5V')).toMatchObject({ draw: 1.8, upper: false }) // 30 LEDs x 60 mA on the CANdle
  expect(b.motorAmps).toBe(8 * 40)
  expect(b.knownDraw).toBe(21.8) // Systemcore 10 + radio 10 + strip 1.8
})

test('an empty slot and a second motor controller are flagged; no PD means no rows', () => {
  const p = competitionRobot('en')
  const pdh = p.nodes.find(n => n.device === 'pdh')!
  delete pdh.slots!.ch10
  p.wires.push({ id: 'x', from: ['pdh', 'ch00_pos'], to: ['sh_bot', 'pos'], awg: 12, color: 'red', waypoints: [] })
  const rows = budget(p, 'en').rows
  expect(rows.find(r => r.channel === 'CH10')!.flags).toEqual(['nofuse'])
  expect(rows.find(r => r.channel === 'CH0')!.flags).toContain('controllers')
  expect(budget(emptyProject('en')).rows).toEqual([])
})
