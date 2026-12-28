import { expect, test } from 'bun:test'
import { deviceRobot, DUT } from '../catalog/testProject'
import { addWire } from '../project'
import type { PortRef, Project } from '../project'
import { validate } from './validate'

const errors = (p: Project) => validate(p, 'en').filter(f => f.severity === 'error')
/** The CIM robot with the motor's leads moved to the given controller pins (null: left open). */
function leads(controller: string, a: string | null, b: string | null): Project {
  let p = deviceRobot('cim', controller)
  p = { ...p, wires: p.wires.filter(w => w.to[0] !== DUT) }
  for (const [lead, pin] of [['m_pos', a], ['m_neg', b]] as const) if (pin) p = addWire(p, ['ctl', pin], [DUT, lead] as PortRef, false)
  return p
}
const motorErrors = (p: Project) => errors(p).filter(f => f.nodeIds.includes(DUT)).map(f => f.message)

test('a CIM on a SPARK MAX passes on A and B, either way round, and not on C', () => {
  expect(errors(leads('spark_max', 'a', 'b'))).toEqual([])
  expect(errors(leads('spark_max', 'b', 'a'))).toEqual([])
  expect(motorErrors(leads('spark_max', 'a', 'c'))).toHaveLength(1)
  expect(motorErrors(leads('spark_max', 'a', null))).toHaveLength(1)
})

test('a Talon FXS takes any two outputs; a SPARK Flex cannot drive a CIM', () => {
  expect(errors(leads('talon_fxs', 'a', 'c'))).toEqual([])
  expect(motorErrors(leads('spark_flex', 'a', 'b'))).toEqual([expect.stringContaining('brushed')])
})

test('a CIM wired straight to a PD channel fails', () => {
  let p = leads('spark_max', null, null)
  p = addWire(p, ['pdh', 'ch05_pos'], [DUT, 'm_pos'], false)
  p = addWire(p, ['pdh', 'ch05_neg'], [DUT, 'm_neg'], false)
  expect(errors(p).length).toBeGreaterThan(0)
})
