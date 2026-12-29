import { describe, expect, test } from 'bun:test'
import { referenceRobot } from './engine/fixtures'
import { wireInfo } from './wireInfo'
import type { Project } from './project'

const p: Project = referenceRobot()
const find = (a: string, b: string, pr = p) => pr.wires.find(w => (w.from.join('.') === a && w.to.join('.') === b) || (w.from.join('.') === b && w.to.join('.') === a))!

describe('wireInfo', () => {
  test('power wire names kind, ends, gauge, colour and the protecting channel', () => {
    const i = wireInfo(p, find('pdh.ch00_pos', 'kr1.pos').id)!
    expect(i.title).toBe('Güç +')
    expect(i.from).toBe('PDH 0+')
    expect(i.awg).toBe(12)
    expect(i.colorName).toBe('Kırmızı')
    expect(i.fuse).toBe('CH00 · 40 A şalter')
    expect(i.summary).toContain('→')
    expect(i.summary).toContain('12 AWG')
  })
  test('a part with a label of its own is named by it', () => {
    const q: Project = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, label: 'Ana PDH' } : n)) }
    expect(wireInfo(q, find('pdh.ch00_pos', 'kr1.pos').id)!.from).toBe('Ana PDH 0+')
  })
  test('negative power wire shares the channel fuse', () => {
    const i = wireInfo(p, find('pdh.ch00_neg', 'kr1.neg').id)!
    expect(i.title).toBe('Güç −')
    expect(i.fuse).toBe('CH00 · 40 A şalter')
  })
  test('CAN wires carry their colour in the title', () => {
    expect(wireInfo(p, find('rio.can_h_s0', 'wh.p1').id)!.title).toBe('CAN H (sarı)')
    expect(wireInfo(p, find('rio.can_l_s0', 'wl.p1').id)!.title).toBe('CAN L (yeşil)')
  })
  test('the WAGO end takes the kind of the net behind it', () => {
    expect(wireInfo(p, find('wh.p2', 'kr1.can_h_1').id)!.title).toBe('CAN H (sarı)')
  })
  test('motor phase, ethernet, signal, USB', () => {
    expect(wireInfo(p, find('sm1.a', 'neo1.a').id)!.title).toBe('Motor fazı')
    expect(wireInfo(p, find('rio.ethernet', 'radio.rio').id)!.title).toBe('Ethernet')
    // The cable's jacket colour is fixed, whatever the stored wire colour says.
    expect(wireInfo(p, find('rio.ethernet', 'radio.rio').id)).toMatchObject({ colorId: 'ethernet', colorName: 'Turkuaz' })
    expect(wireInfo(p, find('rio.rsl_s', 'rsl.lb').id)!.title).toBe('Sinyal')
    const usb: Project = { ...p, wires: [{ id: 'u', from: ['rio', 'usb0'], to: ['rio', 'usb0'], awg: 22, color: 'white', waypoints: [] }] }
    expect(wireInfo(usb, 'u')!.title).toBe('USB')
  })
  test('fuse is only for power wires; unknown wire gives undefined', () => {
    expect(wireInfo(p, find('rio.ethernet', 'radio.rio').id)!.fuse).toBeUndefined()
    expect(wireInfo(p, 'nope')).toBeUndefined()
  })
})
