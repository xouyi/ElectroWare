import { expect, test } from 'bun:test'
import { catalog } from './index'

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
