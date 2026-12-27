import { expect, test } from 'bun:test'
import { deviceMode } from './device'

test('phones held sideways are compact and landscape', () => {
  for (const [w, h] of [[640, 320], [667, 330], [852, 350], [915, 370]] as const) expect(deviceMode(w, h)).toEqual({ compact: true, landscape: true })
})

test('a laptop keeps the desktop layout, a portrait tablet does not', () => {
  expect(deviceMode(1280, 800)).toEqual({ compact: false, landscape: true })
  expect(deviceMode(768, 1024)).toEqual({ compact: true, landscape: false })
})
