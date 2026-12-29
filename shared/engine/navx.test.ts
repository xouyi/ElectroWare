import { describe, expect, test } from 'bun:test'
import { catalog } from '../catalog'
import { baseRobot, deviceRobot } from '../catalog/testProject'
import { buildGuide, wireLine } from '../guide'
import { addWire } from '../project'
import type { PortRef, Project, Rotation } from '../project'
import { carryBoards, freeMxpHost, landed, mxpHost, mxpSeat } from '../mxp'
import { validate } from './validate'

const about = (p: Project, id: string) => validate(p).filter(f => f.nodeIds.includes(id))
const add = (p: Project, x: number, y: number, rotation: Rotation = 0): Project => ({ ...p, nodes: [...p.nodes, { id: 'nx', device: 'navx2', x, y, rotation }] })
const rio = () => baseRobot(false, 'roborio')
const wire = (p: Project, a: PortRef, b: PortRef) => addWire(p, a, b, false)

describe('navX2', () => {
  // Offset that puts the two MXP connectors closest together on whole cells.
  const mxp = (id: string) => catalog[id]!.ports.find(x => x.id === 'mxp')!
  const [dx, dy] = [Math.round(mxp('roborio').x - mxp('navx2').x), Math.round(mxp('roborio').y - mxp('navx2').y)]
  const at = rio().nodes.find(n => n.id === 'rio')!

  test('sitting on the roboRIO MXP port it needs no wire; only the roboRIO itself is an error', () => {
    const p = add(rio(), at.x + dx, at.y + dy)
    expect(about(p, 'nx')).toEqual([])
    expect(validate(p).filter(f => f.severity === 'error').map(f => f.nodeIds)).toEqual([['rio']])
  })
  test('beside the roboRIO, or on it the wrong way round, it is reported', () => {
    for (const p of [add(rio(), 100, 0), add(rio(), at.x + dx, at.y + dy, 180)]) expect(about(p, 'nx').map(f => f.severity)).toEqual(['warning'])
  })
  test('an MXP extension cable or USB connects it; a DIO pin does not', () => {
    const p = add(rio(), 100, 0)
    const cable = wire(p, ['nx', 'mxp'], ['rio', 'mxp'])
    expect(about(cable, 'nx')).toEqual([])
    const line = buildGuide(cable).flatMap(s => s.items).find(i => i.wire?.cable === 'mxp')!
    expect(wireLine(line.wire!)).toBe('MXP uzatma kablosu')
    expect(about(wire(p, ['nx', 'usb'], ['rio', 'usb']), 'nx')).toEqual([])
    expect(about(wire(p, ['nx', 'mxp'], ['rio', 'dio0']), 'nx').length).toBe(1)
  })
  test('dropped over the roboRIO it goes into the MXP port, turned like the roboRIO; beside it, it stays put', () => {
    for (const rotation of [0, 90, 180, 270] as Rotation[]) {
      const p = rio()
      p.nodes = p.nodes.map(n => (n.id === 'rio' ? { ...n, rotation } : n))
      const board = { id: 'nx', device: 'navx2', x: at.x + 8, y: at.y + 1, rotation: 0 as const }
      const n = landed(p, board)
      expect(n).toEqual({ ...board, ...mxpSeat(board, p.nodes.find(x => x.id === 'rio')!) })
      expect(mxpHost({ ...p, nodes: [...p.nodes, n] }, 'nx')?.id).toBe('rio')
      const away = { ...board, x: 100 }
      expect(landed(p, away)).toBe(away)
    }
  })
  test('one board per port, and only MXP boards', () => {
    const p = add(rio(), at.x + dx, at.y + dy)
    expect(freeMxpHost(p, { id: 'b', device: 'navx2', x: at.x + 5, y: at.y + 4, rotation: 0 })).toBeUndefined()
    const pigeon = { id: 'pg', device: 'pigeon2', x: at.x + 5, y: at.y + 4, rotation: 0 as const }
    expect(landed(rio(), pigeon)).toBe(pigeon)
  })
  test('it follows the roboRIO when that is moved or turned, and only then', () => {
    const p = add(rio(), at.x + dx, at.y + dy)
    const change = (id: string, to: object): Project => ({ ...p, nodes: p.nodes.map(n => (n.id === id ? { ...n, ...to } : n)) })
    for (const to of [{ x: 40, y: 7 }, { rotation: 90 }]) {
      const q = carryBoards(p, change('rio', to))
      expect(mxpHost(q, 'nx')?.id).toBe('rio')
    }
    const off = change('nx', { x: 90 })
    expect(carryBoards(p, off)).toBe(off)
    const other = change('radio', { x: 60 })
    expect(carryBoards(p, other)).toBe(other)
  })
  test('on a Systemcore the message says there is no MXP port', () => {
    expect(about(add(baseRobot(), 100, 0), 'nx')[0]!.message).toContain("Systemcore'da MXP portu yok")
  })
})

test('navX3 wired the normal way has no findings; 5 V is too low', () => {
  expect(validate(deviceRobot('navx3'))).toEqual([])
  let p = deviceRobot('navx3')
  p = { ...p, nodes: [...p.nodes, { id: 'reg', device: 'vrm', x: 120, y: 30, rotation: 0 }], wires: p.wires.filter(w => ![w.from, w.to].some(r => r[0] === 'zzdut' && r[1] === 'pos')) }
  p = wire(p, ['reg', 'out_5v_2a_pos'], ['zzdut', 'pos'])
  expect(about(p, 'zzdut').some(f => f.severity === 'error' && f.message.includes('8–30V'))).toBe(true)
})
