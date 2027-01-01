import { describe, expect, test } from 'bun:test'
import { catalog } from './catalog'
import type { DeviceDef } from './catalog'
import { addNote, addWire, addZone, canConnect, emptyProject, freeSpot, nodesInZone, parseProject, partnerPort, portPosition, recolorNote, recolorZone, removeNode, removeNote, removeZone, renameZone, resizeNote, resizeZone, rotatePoint, setNoteText, setZoneDescription, moveNote, notesInZone, defaultNoteSize, wireAwgOptions } from './project'
import type { Project } from './project'
import { moveZone } from './group'
import { swerveRobot } from './engine/fixtures'
import { validate } from './engine/validate'

const twoNodes = (a: string, b: string): Project => ({
  ...emptyProject(),
  nodes: [{ id: 'a', device: a, x: 0, y: 0, rotation: 0 }, { id: 'b', device: b, x: 10, y: 0, rotation: 0 }],
})
const port = (d: string, id: string) => catalog[d]!.ports.find(p => p.id === id)!

describe('parseProject', () => {
  test('migrates old single-terminal Kraken CAN wires onto the in and out pairs', () => {
    const now = swerveRobot()
    const kr = new Set(now.nodes.filter(n => n.device === 'kraken_x60').map(n => n.id))
    const old = (r: [string, string]) => (kr.has(r[0]) ? [r[0], r[1].replace(/_[12]$/, '')] : r)
    const saved = JSON.parse(JSON.stringify({ ...now, wires: now.wires.map(w => ({ ...w, from: old(w.from), to: old(w.to) })) }))
    expect(saved.wires.filter((w: { to: string[] }) => kr.has(w.to[0]!) && w.to[1] === 'can_h').length).toBeGreaterThan(4)
    const p = parseProject(saved)
    expect(p).toEqual(now)
    expect(validate(p)).toEqual([])
  })
  test('accepts an empty project and a valid one', () => {
    expect(parseProject(emptyProject())).toEqual(emptyProject())
    const p = addWire(twoNodes('battery', 'main_breaker'), ['a', 'pos'], ['b', 'batt'], false)
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })
  test('rejects unknown device', () => {
    expect(() => parseProject({ version: 1, name: 'x', ruleset: '2026',
      nodes: [{ id: 'n', device: 'nope', x: 0, y: 0, rotation: 0 }], wires: [] })).toThrow()
  })
  test('rejects a wire to a missing port', () => {
    expect(() => parseProject({ version: 1, name: 'x', ruleset: '2026',
      nodes: [{ id: 'b', device: 'battery', x: 0, y: 0, rotation: 0 }],
      wires: [{ id: 'w', from: ['b', 'pos'], to: ['b', 'ghost'], awg: 6, color: 'red', waypoints: [] }] })).toThrow()
  })
  const base = (nodes: unknown[], wires: unknown[] = []) => ({ version: 1, name: 'x', ruleset: '2026', nodes, wires })
  const node = (extra: object = {}) => ({ id: 'b', device: 'battery', x: 0, y: 0, rotation: 0, ...extra })
  const wire = (extra: object = {}) => ({ id: 'w', from: ['b', 'pos'], to: ['b', 'neg'], awg: 6, color: 'red', waypoints: [], ...extra })
  test('rejects duplicate node ids, wires to missing nodes and non-numeric coordinates', () => {
    expect(() => parseProject(base([node(), node()]))).toThrow('Yinelenen parça')
    expect(() => parseProject(base([node()], [wire({ to: ['zz', 'neg'] })]))).toThrow('olmayan')
    expect(() => parseProject(base([node({ x: '1' })]))).toThrow('Geçersiz parça')
    expect(() => parseProject(base([node({ y: NaN })]))).toThrow('Geçersiz parça')
  })
  test('rejects bad waypoints', () => {
    for (const wp of [[[1]], [[1, 'a']], [[1, Infinity]], ['ab'], [null]])
      expect(() => parseProject(base([node()], [wire({ waypoints: wp })]))).toThrow('yol noktası')
    expect(parseProject(base([node()], [wire({ waypoints: [[1, 2.5]] })])).wires).toHaveLength(1)
  })
  test('rejects wrongly typed optional node fields', () => {
    for (const extra of [{ label: 5 }, { canId: 1.5 }, { canId: 63 }, { canId: -1 }, { canId: '3' }, { termination: 1 }, { leds: 0 }, { leds: 2.5 }, { leds: 2001 }])
      expect(() => parseProject(base([node(extra)]))).toThrow('Geçersiz parça alanı')
    expect(parseProject(base([node({ label: 'a', canId: 62, termination: true, leds: 144 })])).nodes).toHaveLength(1)
  })
  test('rejects bad slots', () => {
    const slot = catalog.pdh!.slots![0]!.id
    const pdh = (slots: unknown) => base([{ ...node(), device: 'pdh', slots }])
    for (const s of [[], 'x', { ghost: 20 }, { [slot]: 0 }, { [slot]: -5 }, { [slot]: '20' }, { [slot]: Infinity }])
      expect(() => parseProject(pdh(s))).toThrow('sigorta')
    expect(parseProject(pdh({ [slot]: 20 })).nodes).toHaveLength(1)
  })
  test('rejects a wire colour outside the palette (it is put into styles)', () => {
    for (const color of ['pink', 'x, url(https://example.com/a)', ''])
      expect(() => parseProject(base([node()], [wire({ color })]))).toThrow('Geçersiz kablo')
  })
  test('rejects duplicate wire ids', () => {
    expect(() => parseProject(base([node()], [wire(), wire()]))).toThrow('Yinelenen kablo')
  })
  test('rejects non-objects and wrong versions', () => {
    for (const bad of [null, 'x', 42, [], { version: 2 }]) expect(() => parseProject(bad)).toThrow()
  })
})

describe('canConnect', () => {
  test('matches kinds and treats any as a wildcard', () => {
    expect(canConnect(port('battery', 'pos'), port('main_breaker', 'batt'))).toBe(true)
    expect(canConnect(port('battery', 'pos'), port('battery', 'neg'))).toBe(false)
    expect(canConnect(port('roborio', 'can_h'), port('roborio', 'can_l'))).toBe(false)
    expect(canConnect(port('wago', 'p1'), port('battery', 'pos'))).toBe(true)
    expect(canConnect(port('roborio', 'can_h'), port('wago', 'p1'))).toBe(true)
  })
})

describe('partnerPort', () => {
  test('finds opposite pole or H/L, undefined when none', () => {
    expect(partnerPort(catalog.battery!, 'pos')).toBe('neg')
    expect(partnerPort(catalog.spark_max!, 'can_h_2')).toBe('can_l_2')
    expect(partnerPort(catalog.roborio!, 'can_l')).toBe('can_h')
    expect(partnerPort(catalog.main_breaker!, 'batt')).toBeUndefined()
    expect(partnerPort(catalog.wago!, 'p1')).toBeUndefined()
  })
})

describe('addWire', () => {
  test('pairs the negative lead and refuses duplicates and self loops', () => {
    let p = twoNodes('battery', 'main_breaker')
    p = addWire(p, ['a', 'pos'], ['b', 'batt'], true)
    expect(p.wires.length).toBe(1)
    expect(p.wires[0]).toMatchObject({ awg: 6, color: 'red' })
    expect(addWire(p, ['a', 'pos'], ['b', 'batt'], true).wires.length).toBe(1)
    expect(addWire(p, ['b', 'batt'], ['a', 'pos'], true).wires.length).toBe(1)
    expect(addWire(p, ['a', 'pos'], ['a', 'pos'], true).wires.length).toBe(1)
  })
  test('pairs negative leads when both ends have a partner', () => {
    const p = addWire(twoNodes('pdh', 'spark_max'), ['a', 'ch00_pos'], ['b', 'pos'], true)
    expect(p.wires.map(w => [w.color, w.awg])).toEqual([['red', 12], ['black', 12]])
  })
  test('a drawn pair keeps its corners, the partner half a cell over toward its own pin', () => {
    const p = addWire(twoNodes('pdh', 'spark_max'), ['a', 'ch00_pos'], ['b', 'pos'], true, [[20, 30], [20, 2]])
    const [pos, neg] = p.wires
    expect(pos!.waypoints).toEqual([[20, 30], [20, 2]])
    const a = portPosition(p.nodes[0]!, catalog.pdh!, 'ch00_pos'), b = portPosition(p.nodes[0]!, catalog.pdh!, 'ch00_neg')
    const dx = b.x < a.x ? -0.5 : 0.5, dy = b.y < a.y ? -0.5 : 0.5
    expect(neg!.waypoints).toEqual([[20 + dx, 30 + dy], [20 + dx, 2 + dy]])
  })
  test('returns the project unchanged for a stale node ref when paired', () => {
    const p = twoNodes('pdh', 'spark_max')
    expect(addWire(p, ['ghost', 'ch00_pos'], ['b', 'pos'], true)).toBe(p)
    expect(addWire(p, ['a', 'ch00_pos'], ['ghost', 'pos'], true)).toBe(p)
  })
  test('does not pair a wire that touches the battery', () => {
    const p = addWire(twoNodes('battery', 'pdh'), ['a', 'neg'], ['b', 'main_neg'], true)
    expect(p.wires.length).toBe(1)
    expect(addWire(twoNodes('battery', 'pdh'), ['a', 'pos'], ['b', 'main_pos'], true).wires.length).toBe(1)
  })
  test('creates both CAN wires when paired', () => {
    const p = addWire(twoNodes('roborio', 'spark_max'), ['a', 'can_h'], ['b', 'can_h_1'], true)
    expect(p.wires.map(w => w.color).sort()).toEqual(['green', 'yellow'])
    expect(p.wires.every(w => w.awg === 22)).toBe(true)
  })
  test('motor phase wires are 12 AWG with phase colours', () => {
    const p = addWire(twoNodes('spark_max', 'neo'), ['a', 'b'], ['b', 'b'], false)
    expect(p.wires[0]).toMatchObject({ awg: 12, color: 'black' })
  })
  test('power wire into a WAGO takes the other end defaults', () => {
    const p = addWire(twoNodes('pdh', 'wago'), ['a', 'ch00_neg'], ['b', 'p1'], false)
    expect(p.wires[0]).toMatchObject({ awg: 12, color: 'black' })
  })
  test('CAN wire into a WAGO is yellow 22 AWG; WAGO to WAGO is white 22 AWG', () => {
    const can = addWire(twoNodes('roborio', 'wago'), ['a', 'can_h'], ['b', 'p1'], false)
    expect(can.wires[0]).toMatchObject({ awg: 22, color: 'yellow' })
    const w = addWire({ ...twoNodes('wago', 'wago') }, ['a', 'p1'], ['b', 'p1'], false)
    expect(w.wires[0]).toMatchObject({ awg: 22, color: 'white' })
  })
  test('does not mutate its input', () => {
    const p = twoNodes('battery', 'main_breaker')
    addWire(p, ['a', 'pos'], ['b', 'batt'], true)
    expect(p.wires).toEqual([])
  })
})

test('removeNode drops attached wires', () => {
  const p = addWire(twoNodes('battery', 'main_breaker'), ['a', 'pos'], ['b', 'batt'], false)
  expect(removeNode(p, 'a').wires).toEqual([])
  expect(removeNode(p, 'a').nodes.map(n => n.id)).toEqual(['b'])
})

test('rotatePoint maps the device frame into the rotated box', () => {
  const def = { width: 4, height: 2 } as DeviceDef
  expect([0, 90, 180, 270].map(r => rotatePoint(def, r as 0 | 90 | 180 | 270, 1, 0)))
    .toEqual([{ x: 1, y: 0 }, { x: 2, y: 1 }, { x: 3, y: 2 }, { x: 0, y: 3 }])
})

test('portPosition rotates around the device box', () => {
  const def = { width: 4, height: 2, ports: [{ id: 'p', x: 1, y: 0 }] } as DeviceDef
  const at = (r: 0 | 90 | 180 | 270) => portPosition({ id: 'n', device: 'x', x: 10, y: 10, rotation: r }, def, 'p')
  expect(at(0)).toEqual({ x: 11, y: 10 })
  expect(at(90)).toEqual({ x: 12, y: 11 })
  expect(at(180)).toEqual({ x: 13, y: 12 })
  expect(at(270)).toEqual({ x: 10, y: 13 })
})

describe('zones', () => {
  const base = (): Project => ({ ...twoNodes('spark_max', 'neo'), wires: [{ id: 'w1', from: ['a', 'a'], to: ['b', 'a'], awg: 12, color: 'red', waypoints: [[5, 20]] }] })
  test('addZone names and sizes a zone; nodesInZone goes by the part centre', () => {
    let p = addZone(base(), { name: '  Sürüş ', x: -1, y: -1, w: 12, h: 8 })
    expect(p.zones).toEqual([{ id: 'z1', name: 'Sürüş', x: -1, y: -1, w: 12, h: 8 }])
    expect(nodesInZone(p, 'z1')).toEqual(['a'])
    p = addZone(p, { name: '', x: 0, y: 0, w: 1, h: 1 })
    expect(p.zones![1]).toMatchObject({ id: 'z2', name: 'Alan 2', w: 2, h: 2 })
  })
  test('moveZone carries the parts inside and the corners of wires between them', () => {
    let p = addZone(base(), { name: 'Hepsi', x: -2, y: -2, w: 40, h: 20 })
    p = moveZone(p, 'z1', 3, 1)
    expect(p.nodes.map(n => [n.x, n.y])).toEqual([[3, 1], [13, 1]])
    expect(p.wires[0]!.waypoints).toEqual([[8, 21]])
    const q = moveZone(addZone(base(), { name: 'Bir', x: -1, y: -1, w: 12, h: 8 }), 'z1', 2, 0)
    expect(q.nodes.map(n => n.x)).toEqual([2, 10])
    expect(q.wires[0]!.waypoints).toEqual([[5, 20]])
  })
  test('resize keeps 2x2 at least, rename trims, remove leaves the parts, no-ops return the same project', () => {
    const p = addZone(base(), { name: 'A', x: 0, y: 0, w: 4, h: 4 })
    expect(resizeZone(p, 'z1', { x: 1, y: 1, w: 1, h: 9 }).zones![0]).toMatchObject({ x: 1, y: 1, w: 2, h: 9 })
    expect(renameZone(p, 'z1', '  Atıcı  ').zones![0]!.name).toBe('Atıcı')
    expect(renameZone(p, 'z1', 'A')).toBe(p)
    expect(moveZone(p, 'z1', 0, 0)).toBe(p)
    expect(recolorZone(p, 'z1', 'blue').zones![0]!.color).toBe('blue')
    const r = removeZone(p, 'z1')
    expect(r.zones).toEqual([])
    expect(r.nodes).toBe(p.nodes)
  })
  test('parseProject accepts projects without zones and rejects bad zones', () => {
    const p = addZone(base(), { name: 'A', x: 0, y: 0, w: 4, h: 4 })
    expect(parseProject(JSON.parse(JSON.stringify(p))).zones).toHaveLength(1)
    expect(parseProject(JSON.parse(JSON.stringify(base()))).zones).toBeUndefined()
    const bad = (z: object) => () => parseProject({ ...JSON.parse(JSON.stringify(p)), zones: [{ ...p.zones![0], ...z }] })
    expect(bad({ w: 1 })).toThrow()
    expect(bad({ x: Infinity })).toThrow()
    expect(bad({ name: 'x'.repeat(41) })).toThrow()
    expect(bad({ color: 'pink' })).toThrow()
    for (const color of ['orange', 'cyan']) expect(parseProject(JSON.parse(JSON.stringify({ ...p, zones: [{ ...p.zones![0], color }] }))).zones![0]!.color).toBe(color)
    expect(() => parseProject({ ...JSON.parse(JSON.stringify(p)), zones: Array.from({ length: 51 }, (_, i) => ({ ...p.zones![0], id: `z${i}` })) })).toThrow()
  })
})

describe('notes', () => {
  test('a clicked note is 10x5 at normal zoom and grows when zoomed out, within bounds', () => {
    expect(defaultNoteSize(1)).toEqual({ w: 10, h: 5 })
    expect(defaultNoteSize(2)).toEqual({ w: 10, h: 5 })
    expect(defaultNoteSize(0.4)).toEqual({ w: 25, h: 13 })
    expect(defaultNoteSize(0.2)).toEqual({ w: 40, h: 20 })
    expect(defaultNoteSize(0)).toEqual({ w: 40, h: 20 })
  })

  const base = (): Project => twoNodes('spark_max', 'neo')
  test('addNote sizes at least 3x2, trims text; helpers return the same project when nothing changes', () => {
    let p = addNote(base(), { text: 'x'.repeat(600), x: 1, y: 1, w: 1, h: 1 })
    expect(p.notes![0]).toMatchObject({ id: 'n1', w: 3, h: 2 })
    expect(p.notes![0]!.text).toHaveLength(500)
    p = setNoteText(p, 'n1', 'merhaba')
    expect(p.notes![0]!.text).toBe('merhaba')
    expect(setNoteText(p, 'n1', 'merhaba')).toBe(p)
    p = moveNote(p, 'n1', 4, 5)
    expect(p.notes![0]).toMatchObject({ x: 4, y: 5 })
    expect(moveNote(p, 'n1', 4, 5)).toBe(p)
    expect(resizeNote(p, 'n1', { x: 4, y: 5, w: 9, h: 1 }).notes![0]).toMatchObject({ w: 9, h: 2 })
    expect(recolorNote(p, 'n1', 'red').notes![0]!.color).toBe('red')
    expect(removeNote(p, 'n1').notes).toEqual([])
    expect(removeNote(p, 'zz')).toBe(p)
  })
  test('moveZone carries notes whose centre is inside; zone description is trimmed and bounded', () => {
    let p = addZone(base(), { name: 'A', x: -1, y: -1, w: 12, h: 8 })
    p = addNote(p, { text: 'in', x: 2, y: 2, w: 4, h: 2 })
    p = addNote(p, { text: 'out', x: 30, y: 30, w: 4, h: 2 })
    expect(notesInZone(p, 'z1')).toEqual(['n1'])
    const q = moveZone(p, 'z1', 2, 1)
    expect(q.notes!.map(n => [n.x, n.y])).toEqual([[4, 3], [30, 30]])
    expect(setZoneDescription(p, 'z1', '  iki motor  ').zones![0]!.description).toBe('iki motor')
    expect(setZoneDescription(p, 'z1', 'x'.repeat(200)).zones![0]!.description).toHaveLength(120)
  })
  test('parseProject loads old projects and rejects bad notes', () => {
    const p = addNote(base(), { text: 'a', x: 0, y: 0, w: 4, h: 3, color: 'blue' })
    expect(parseProject(JSON.parse(JSON.stringify(p))).notes).toHaveLength(1)
    expect(parseProject(JSON.parse(JSON.stringify(base()))).notes).toBeUndefined()
    const bad = (n: object) => () => parseProject({ ...JSON.parse(JSON.stringify(p)), notes: [{ ...p.notes![0], ...n }] })
    expect(bad({ text: 'x'.repeat(501) })).toThrow()
    expect(bad({ text: 5 })).toThrow()
    expect(bad({ x: NaN })).toThrow()
    expect(bad({ w: 1 })).toThrow()
    expect(bad({ color: 'pink' })).toThrow()
    expect(() => parseProject({ ...JSON.parse(JSON.stringify(p)), notes: Array.from({ length: 101 }, (_, i) => ({ ...p.notes![0], id: `n${i}` })) })).toThrow()
    const z = addZone(p, { name: 'A', x: 0, y: 0, w: 4, h: 4 })
    expect(() => parseProject({ ...JSON.parse(JSON.stringify(z)), zones: [{ ...z.zones![0], description: 5 }] })).toThrow()
  })
})

describe('freeSpot', () => {
  test('keeps the asked cell on an empty canvas', () => {
    expect(freeSpot(emptyProject(), 'roborio', 5, 7)).toEqual({ x: 5, y: 7 })
  })
  test('moves a new part off the parts already there, as close as it can', () => {
    let p = emptyProject()
    for (const d of ['battery', 'main_breaker', 'pdh', 'roborio']) {
      const at = freeSpot(p, d, 0, 0)
      p = { ...p, nodes: [...p.nodes, { id: d, device: d, x: at.x, y: at.y, rotation: 0 }] }
    }
    const box = (n: Project['nodes'][number]) => {
      const d = catalog[n.device]!
      return { x: n.x, y: n.y, r: n.x + d.width, b: n.y + d.height }
    }
    for (const a of p.nodes) for (const b of p.nodes) {
      if (a === b) continue
      const A = box(a), B = box(b)
      expect(A.x < B.r && B.x < A.r && A.y < B.b && B.y < A.b).toBe(false)
    }
    // Close by: within a few part widths of the asked cell.
    for (const n of p.nodes) expect(Math.hypot(n.x, n.y)).toBeLessThan(60)
  })
})

test('a new wire takes a gauge both terminals accept', () => {
  const p = { ...emptyProject(), nodes: [{ id: 'pdh', device: 'pdh', x: 0, y: 0, rotation: 0 as const }, { id: 'rio', device: 'roborio', x: 30, y: 0, rotation: 0 as const }] }
  const w = addWire(p, ['pdh', 'ch20_pos'], ['rio', 'pos'], false).wires[0]!
  const range = catalog.pdh!.ports.find(x => x.id === 'ch20_pos')!.awg!
  expect(w.awg).toBeGreaterThanOrEqual(range[0])
  expect(w.awg).toBeLessThanOrEqual(range[1])
  // A high-current channel keeps the 12 AWG default.
  expect(addWire(p, ['pdh', 'ch00_pos'], ['rio', 'pos'], false).wires[0]!.awg).toBe(12)
})

describe('wire gauge options and a branch style', () => {
  test('only gauges both terminals accept are offered, plus the wire own', () => {
    let p: Project = { ...emptyProject(), nodes: [{ id: 'a', device: 'pdh', x: 0, y: 0, rotation: 0 }, { id: 'b', device: 'rsl', x: 20, y: 0, rotation: 0 }, { id: 'w', device: 'wago', x: 30, y: 0, rotation: 0 }] }
    p = addWire(p, ['a', 'ch20_pos'], ['b', 'la'], false)
    expect(wireAwgOptions(p, p.wires[0]!).every(a => a >= 14 || a === p.wires[0]!.awg)).toBe(true)
    p = addWire(p, ['a', 'ch00_pos'], ['w', 'p1'], false)
    const w = p.wires.at(-1)!
    expect(wireAwgOptions(p, w)).toContain(12)
    expect(wireAwgOptions(p, w)).not.toContain(6)
    expect(wireAwgOptions({ ...p, wires: [{ ...w, awg: 6 }] }, { ...w, awg: 6 })).toContain(6)
  })
  test('4 AWG is offered from the breaker to the PD, 10 AWG on a motor channel', () => {
    let p: Project = { ...emptyProject(), nodes: [{ id: 'bat', device: 'battery', x: 0, y: 0, rotation: 0 }, { id: 'brk', device: 'main_breaker', x: 30, y: 0, rotation: 0 }, { id: 'pd', device: 'pdh', x: 50, y: 0, rotation: 0 }, { id: 'k', device: 'kraken_x60', x: 90, y: 0, rotation: 0 }] }
    p = addWire(addWire(addWire(p, ['bat', 'pos'], ['brk', 'batt'], false), ['brk', 'aux'], ['pd', 'main_pos'], false), ['pd', 'ch00_pos'], ['k', 'pos'], false)
    // The SB50 contacts on the battery lead stop at 6 AWG; a breaker stud takes a 4 AWG lug.
    expect(p.wires.map(w => wireAwgOptions(p, w))).toEqual([[6], [4, 6], [10, 12]])
  })
  test('a style applies to the first wire only and is clamped to the terminals', () => {
    const p: Project = { ...emptyProject(), nodes: [{ id: 'a', device: 'pdh', x: 0, y: 0, rotation: 0 }, { id: 'w', device: 'wago', x: 30, y: 0, rotation: 0 }] }
    const q = addWire(p, ['w', 'p2'], ['a', 'ch00_pos'], true, [], { awg: 12, color: 'blue' })
    expect(q.wires).toHaveLength(1)
    expect(q.wires[0]).toMatchObject({ awg: 12, color: 'blue' })
  })
})
