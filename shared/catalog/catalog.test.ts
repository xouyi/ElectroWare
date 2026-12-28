import { expect, test } from 'bun:test'
import { catalog, shortOf } from './index'
import { vendorOf } from './vendors'

test('every device has unique port ids inside its body', () => {
  for (const d of Object.values(catalog)) {
    const ids = d.ports.map(p => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of d.ports) {
      expect(p.x >= 0 && p.x <= d.width && p.y >= 0 && p.y <= d.height).toBe(true)
    }
  }
})

test('every device label lies inside its body', () => {
  for (const d of Object.values(catalog)) for (const l of d.labels ?? []) {
    expect(l.x >= 0 && l.x <= d.width && l.y >= 0 && l.y <= d.height).toBe(true)
  }
})

test('every slot has a positive and a negative port in its group', () => {
  for (const d of Object.values(catalog)) for (const s of d.slots ?? []) {
    const kinds = d.ports.filter(p => p.group === s.group).map(p => p.kind).sort()
    expect(kinds).toEqual(['power_neg', 'power_pos'])
  }
})

test('internal groups reference existing ports', () => {
  for (const d of Object.values(catalog)) for (const g of d.internal ?? []) for (const id of g) {
    expect(d.ports.some(p => p.id === id)).toBe(true)
  }
})

test('pdh matches the verified channel layout', () => {
  const pdh = catalog.pdh!
  expect(pdh.slots!.filter(s => s.type === 'ato').length).toBe(20)
  expect(pdh.slots!.filter(s => s.type === 'atm').length).toBe(4)
  expect(pdh.slots!.filter(s => s.switched).length).toBe(1)
  expect(pdh.slots!.find(s => s.switched)!.id).toBe('ch23')
  expect(pdh.canTermination).toBe('switch')
})

test('swerve electronics are in the catalog', () => {
  for (const id of ['vrm', 'mpm', 'through_bore_encoder', 'canivore', 'spark_flex', 'neo_vortex', 'neo_550']) {
    expect(catalog[id]?.id).toBe(id)
  }
  expect(catalog.vrm!.role).toBe('regulator')
  expect(catalog.mpm!.role).toBe('sub_pd')
  expect(catalog.canivore!.role).toBe('can_bridge')
})

test('mpm has six fused channels, each with a pos and neg port', () => {
  const mpm = catalog.mpm!
  expect(mpm.slots!.map(s => s.id)).toEqual(['ch00', 'ch01', 'ch02', 'ch03', 'ch04', 'ch05'])
  for (const s of mpm.slots!) {
    expect(s.type).toBe('atm')
    expect(mpm.ports.find(p => p.id === `${s.group}_pos`)?.kind).toBe('power_pos')
    expect(mpm.ports.find(p => p.id === `${s.group}_neg`)?.kind).toBe('power_neg')
  }
})

test('every maxWires is at least 1, and Kraken CAN is an in and out pair of single-wire pins', () => {
  for (const d of Object.values(catalog)) for (const p of d.ports) {
    if (p.maxWires !== undefined) expect(p.maxWires).toBeGreaterThanOrEqual(1)
  }
  for (const id of ['kraken_x60', 'kraken_x44']) {
    const d = catalog[id]!
    expect(d.name).toEndWith('(Talon FX)')
    expect(d.ports.filter(p => p.kind === 'can_h' || p.kind === 'can_l').map(p => [p.id, p.maxWires])).toEqual(
      ['can_h_1', 'can_l_1', 'can_h_2', 'can_l_2'].map(id => [id, undefined]))
    expect(d.internal).toEqual([['can_h_1', 'can_h_2'], ['can_l_1', 'can_l_2']])
  }
})

test('every shortName fits in 12 characters', () => {
  for (const d of Object.values(catalog)) if (d.shortName !== undefined) expect(d.shortName.length).toBeLessThanOrEqual(12)
  expect(catalog.wago!.shortName).toBe('WAGO')
})

test('abbreviations are the ones the community uses and win in tight places', () => {
  const abbr = Object.values(catalog).filter(d => d.abbr).map(d => [d.id, d.abbr])
  expect(Object.fromEntries(abbr)).toEqual({ pdh: 'PDH', mpm: 'MPM', vrm: 'VRM', rsl: 'RSL', roborio: 'RIO', pcm: 'PCM', ph: 'PH', servo_power_module: 'SPM' })
  expect(shortOf(catalog.rsl)).toBe('RSL')
  expect(shortOf(catalog.battery)).toBe('12V battery')
  expect(shortOf(catalog.neo)).toBe('NEO')
})

test('roborio exposes ten DIO signal ports, 0 at the top', () => {
  const dio = catalog.roborio!.ports.filter(p => /^dio\d$/.test(p.id))
  expect(dio.map(p => p.id)).toEqual(Array.from({ length: 10 }, (_, i) => `dio${i}`))
  expect(dio.every(p => p.kind === 'signal')).toBe(true)
  for (let i = 1; i < 10; i++) expect(dio[i]!.y).toBeGreaterThan(dio[i - 1]!.y)
})

test('every device has a Turkish description and wiring hint of at most 240 characters', () => {
  for (const d of Object.values(catalog)) {
    expect({ id: d.id, description: !!d.description && d.description.length <= 240, hint: !!d.hint && d.hint.length <= 240 })
      .toEqual({ id: d.id, description: true, hint: true })
  }
})

test('every catalog device has a vendor', () => {
  for (const id of Object.keys(catalog)) expect(vendorOf(id)).not.toBe('')
})

test('every slot centre lies inside its body with a margin', () => {
  for (const d of Object.values(catalog)) for (const s of d.slots ?? []) {
    expect({ d: d.id, s: s.id, in: s.x >= 1 && s.x <= d.width - 1 && s.y >= 1 && s.y <= d.height - 1 }).toEqual({ d: d.id, s: s.id, in: true })
  }
})

test('pdp2: 24 unswitched 40A breaker channels and no CAN', () => {
  const pdp2 = catalog.pdp2!
  expect(pdp2.slots!.map(s => s.id)).toEqual(catalog.pdh!.slots!.map(s => s.id))
  expect(pdp2.slots!.every(s => s.type === 'ato' && s.maxAmps === 40 && !s.switched)).toBe(true)
  expect(pdp2.canTermination).toBeUndefined()
  expect(pdp2.ports.some(p => p.kind === 'can_h' || p.kind === 'can_l')).toBe(false)
})
