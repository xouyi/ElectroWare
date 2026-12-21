import { describe, expect, test } from 'bun:test'
import { portDir, route, toPath } from './route'
import type { Pt } from './route'

const L = { x: -1, y: 0 }, R = { x: 1, y: 0 }, U = { x: 0, y: -1 }, D = { x: 0, y: 1 }
const orthogonal = (pts: Pt[]) => pts.slice(1).every((q, i) => q.x === pts[i]!.x || q.y === pts[i]!.y)

describe('portDir', () => {
  test('points to the nearest edge', () => {
    expect(portDir({ x: 0, y: 5 }, 10, 10)).toEqual(L)
    expect(portDir({ x: 10, y: 5 }, 10, 10)).toEqual(R)
    expect(portDir({ x: 4, y: 1 }, 10, 10)).toEqual(U)
    expect(portDir({ x: 5, y: 9 }, 10, 10)).toEqual(D)
  })
})

describe('route', () => {
  test('facing ports get a Z through the middle column', () => {
    const pts = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, L)
    expect(pts).toEqual([{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 64 }, { x: 144, y: 64 }, { x: 160, y: 64 }])
    expect(toPath(pts)).toBe('M0,0 L16,0 L80,0 L80,64 L144,64 L160,64')
  })
  test('ports on the same side loop around the outside instead of crossing the body', () => {
    const pts = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, R)
    expect(pts.every(p => p.x <= 176)).toBe(true)
    expect(pts).toContainEqual({ x: 176, y: 0 })
    expect(pts).toContainEqual({ x: 176, y: 64 })
    expect(orthogonal(pts)).toBe(true)
  })
  test('lane shifts the middle leg by 8px steps', () => {
    const a = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, L, [], -0.5)
    const b = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, L, [], 0.5)
    expect(b[2]!.x - a[2]!.x).toBe(8)
  })
  test('passes through waypoints with right angles only', () => {
    const pts = route({ x: 0, y: 0 }, U, { x: 200, y: 100 }, L, [{ x: 96, y: -48 }, { x: 160, y: 32 }])
    expect(pts).toContainEqual({ x: 96, y: -48 })
    expect(pts).toContainEqual({ x: 160, y: 32 })
    expect(pts[1]).toEqual({ x: 0, y: -16 })
    expect(pts.at(-2)).toEqual({ x: 184, y: 100 })
    expect(orthogonal(pts)).toBe(true)
  })
  test('a port facing up is entered from above, not through the part below it', () => {
    const pts = route({ x: 0, y: 300 }, R, { x: 200, y: 100 }, U)
    expect(pts).toEqual([{ x: 0, y: 300 }, { x: 16, y: 300 }, { x: 16, y: 84 }, { x: 200, y: 84 }, { x: 200, y: 100 }])
    expect(route({ x: 0, y: 0 }, R, { x: 200, y: 100 }, U)).toEqual(
      [{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 84 }, { x: 200, y: 100 }])
  })
  test('after the last waypoint, an up-facing port is still entered from above', () => {
    const pts = route({ x: 0, y: 300 }, R, { x: 200, y: 100 }, U, [{ x: 96, y: 200 }])
    expect(pts.slice(-3)).toEqual([{ x: 96, y: 84 }, { x: 200, y: 84 }, { x: 200, y: 100 }])
  })
  test('mixed directions and vertical pairs stay orthogonal', () => {
    for (const [ds, dt] of [[R, D], [U, L], [D, U], [U, U], [D, D]] as const) {
      expect(orthogonal(route({ x: 10, y: 20 }, ds, { x: 130, y: 210 }, dt))).toBe(true)
    }
  })
})
