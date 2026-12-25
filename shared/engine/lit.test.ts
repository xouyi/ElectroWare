import { expect, test } from 'bun:test'
import { DUT, deviceRobot } from '../catalog/testProject'
import { competitionRobot } from './guideSchematics'
import { litStrips, poweredScreens } from './lit'

const robot = () => deviceRobot('led_strip')
const without = (port: string) => {
  const p = robot()
  return { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => r[0] === DUT && r[1] === port)) }
}

test('a correctly wired strip lights', () => {
  expect([...litStrips(robot())]).toEqual([DUT])
})

test.each(['pos', 'neg', 'din'])('a strip without its %s wire stays dark', (port) => {
  expect(litStrips(without(port)).size).toBe(0)
})

test('a Systemcore screen is on only while its power wire is there', () => {
  const p = competitionRobot('en')
  const core = p.nodes.find(n => n.device === 'systemcore')!.id
  expect([...poweredScreens(p)]).toEqual([core])
  expect(poweredScreens({ ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => r[0] === core && r[1] === 'pos')) }).size).toBe(0)
})
