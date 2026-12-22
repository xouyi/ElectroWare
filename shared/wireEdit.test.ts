import { describe, expect, test } from 'bun:test'
import { chain, elbow, movable, moveCorner, moveSegment, nearestRun, pointOnRun, simplify, turns, withCorner } from './wireEdit'
import type { Pt } from './route'

const P = (x: number, y: number): Pt => ({ x, y })

describe('simplify', () => {
  test('drops repeated and collinear points but keeps both ends', () => {
    expect(simplify([P(0, 0), P(0, 0), P(8, 0), P(16, 0), P(16, 8)])).toEqual([P(0, 0), P(16, 0), P(16, 8)])
  })
  test('cuts a run that doubles back at its turning point', () => {
    expect(simplify([P(0, 0), P(16, 0), P(8, 0), P(8, 8)])).toEqual([P(0, 0), P(8, 0), P(8, 8)])
  })
})

describe('chain', () => {
  test('keeps the stub ends of a straight wire so its run can be grabbed', () => {
    const f = chain([P(0, 0), P(16, 0), P(32, 0), P(48, 0), P(64, 0)])
    expect(f).toEqual([P(0, 0), P(16, 0), P(48, 0), P(64, 0)])
  })
})

describe('moveSegment', () => {
  // s -> a -> (a.x, 40) -> (80, 40) -> (80, 0)=b -> t
  const f = [P(0, 0), P(16, 0), P(16, 40), P(80, 40), P(80, 0), P(96, 0)]
  test('moves a horizontal run up or down; neighbours follow and stay orthogonal', () => {
    const w = moveSegment(f, 2, P(50, 24))
    expect(w).toEqual([P(16, 0), P(16, 24), P(80, 24), P(80, 0)])
  })
  test('moves a vertical run sideways', () => {
    const g = [P(0, 0), P(16, 0), P(16, 40), P(80, 40), P(80, 0), P(96, 0)]
    expect(moveSegment(g, 1, P(32, 10))).toEqual([P(32, 0), P(32, 40), P(80, 40), P(80, 0)])
  })
  test('the run between two stub ends of a straight wire moves perpendicular', () => {
    expect(moveSegment([P(0, 0), P(16, 0), P(48, 0), P(64, 0)], 1, P(30, 16))).toEqual([P(16, 16), P(48, 16)])
  })
})

describe('moveCorner', () => {
  const f = [P(0, 0), P(16, 0), P(16, 40), P(80, 40), P(80, 0), P(96, 0)]
  test('keeps both adjoining runs orthogonal', () => {
    expect(moveCorner(f, 3, P(88, 56))).toEqual([P(16, 0), P(16, 56), P(88, 56), P(88, 0)])
  })
  test('a neighbour that is a pin is left alone', () => {
    expect(moveCorner(f, 1, P(24, 8)).at(0)).toEqual(P(24, 8))
  })
})

describe('turns and elbow', () => {
  test('turns lists only real corners', () => {
    expect(turns([P(0, 0), P(16, 0), P(16, 40), P(80, 40), P(80, 0), P(96, 0)])).toEqual([1, 2, 3, 4])
    expect(turns([P(0, 0), P(16, 0), P(48, 0), P(64, 0)])).toEqual([])
  })
  test('elbow is none when the move is straight, else leaves along the dominant axis', () => {
    expect(elbow(P(0, 0), P(10, 0))).toBeUndefined()
    expect(elbow(P(0, 0), P(40, 8))).toEqual(P(40, 0))
    expect(elbow(P(0, 0), P(8, 40))).toEqual(P(0, 40))
  })
})

test('a stub end that continues the pin line straight is not stored as a corner', () => {
  // run [P(16,0), P(16,40)] moved sideways: the first point stays on the pin line, only real corners remain
  const f = [P(0, 0), P(16, 0), P(48, 0), P(48, 40), P(96, 40)]
  expect(moveSegment(f, 2, P(64, 0))).toEqual([P(64, 0), P(64, 40)])
})

describe('the runs that leave a pin', () => {
  const f = [P(0, 0), P(16, 0), P(16, 40), P(80, 40), P(80, 0), P(96, 0)]
  test('the first run moves behind a short stub that stays on the pin line', () => {
    expect(moveSegment(f, 0, P(5, 24))).toEqual([P(8, 0), P(8, 24), P(16, 24), P(16, 40), P(80, 40), P(80, 0)])
  })
  test('the last run does the same at the other pin', () => {
    expect(moveSegment(f, 4, P(90, 24))).toEqual([P(16, 0), P(16, 40), P(80, 40), P(80, 24), P(88, 24), P(88, 0)])
  })
  test('dropping it back on its own lane leaves the wire as it was', () => {
    expect(moveSegment(f, 0, P(5, 0))).toEqual([P(16, 0), P(16, 40), P(80, 40), P(80, 0)])
  })
  test('every run is draggable once the wire has a run besides the pin ends', () => {
    expect(f.slice(1).map((_, k) => movable(f, k))).toEqual([true, true, true, true, true])
    expect(movable([P(0, 0), P(8, 0)], 0)).toBe(false)
  })
})

describe('a corner added on a straight run', () => {
  // pin -> stub (16,0) -> (16,40) -> (80,40) -> stub (80,0) -> pin
  const f = [P(0, 0), P(16, 0), P(16, 40), P(80, 40), P(80, 0), P(96, 0)]
  test('stays in the stored waypoints, without the pin stubs', () => {
    expect(withCorner(f, 2, P(48, 40))).toEqual([P(16, 0), P(16, 40), P(48, 40), P(80, 40), P(80, 0)])
  })
  test('splits the run in the chain, so the half after it can be dragged into a step', () => {
    const keep = [P(48, 40)]
    const g = chain([P(0, 0), P(16, 0), P(16, 40), P(48, 40), P(80, 40), P(80, 0), P(96, 0)], keep)
    expect(g).toEqual([P(0, 0), P(16, 0), P(16, 40), P(48, 40), P(80, 40), P(80, 0), P(96, 0)])
    expect(moveSegment(g, 3, P(60, 56))).toEqual([P(16, 0), P(16, 40), P(48, 40), P(48, 56), P(80, 56), P(80, 0)])
  })
})

describe('runs under a point', () => {
  const f = [P(0, 0), P(16, 0), P(16, 64), P(80, 64)]
  const snap = (v: number) => Math.round(v / 8) * 8
  test('the nearest run is found by distance to its segment', () => {
    expect(nearestRun(f, P(8, 3))).toBe(0)
    expect(nearestRun(f, P(20, 30))).toBe(1)
    expect(nearestRun(f, P(60, 70))).toBe(2)
  })
  test('the corner lands on the run at the pointer place, snapped along it', () => {
    expect(pointOnRun(f, 2, P(61, 70), snap)).toEqual(P(64, 64))
    expect(pointOnRun(f, 1, P(20, 29), snap)).toEqual(P(16, 32))
  })
})
