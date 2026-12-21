import { expect, test } from 'bun:test'
import { buildBom } from './bom'
import { referenceRobot } from './engine/fixtures'
import { emptyProject } from './project'

test('reference robot bill of materials', () => {
  const b = buildBom(referenceRobot())
  expect(b.parts).toContainEqual({ name: 'Kraken X60 (Talon FX)', count: 1 })
  expect(b.parts).toContainEqual({ name: 'WAGO 221-413 Splicing Connector', count: 2 })
  expect(b.channels).toHaveLength(4)
  const ch00 = b.channels.find(c => c.channel === 'ch00')!
  expect(ch00.amps).toBe(40)
  expect(ch00.awg).toBe(12)
  expect(ch00.load).toBe('Kraken X60 (Talon FX)')
  const names = b.canDevices.map(d => d.name)
  expect(names).toContain('Kraken X60 (Talon FX)')
  expect(names).toContain('SPARK MAX')
  expect(names).not.toContain('WAGO 221-413 Splicing Connector')
  expect(b.canDevices.find(d => d.name === 'Kraken X60 (Talon FX)')!.canId).toBe(10)
})

test('empty project gives three empty lists', () => {
  expect(buildBom(emptyProject())).toEqual({ parts: [], channels: [], canDevices: [] })
})
