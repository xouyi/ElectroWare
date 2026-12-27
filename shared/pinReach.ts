import type { Pt } from './route'

/** How far from a pin's centre, in screen px, a press still means that pin. A finger is blunter than a mouse. */
export const pinReach = (touch: boolean) => (touch ? 22 : 12)

/**
 * The pins (flow px) within reach of `at`, nearest first. With `centre` (a finger on that part's body), only pins
 * nearer than the part's middle count: zoomed out, the reach would otherwise cover the whole part and it could never
 * be tapped or selected.
 */
export function pinsInReach<T extends Pt>(pins: T[], at: Pt, zoom: number, touch: boolean, centre?: Pt): T[] {
  const max = Math.min(pinReach(touch) / zoom, touch && centre ? Math.hypot(centre.x - at.x, centre.y - at.y) : Infinity)
  return pins.map(p => ({ p, d: Math.hypot(p.x - at.x, p.y - at.y) })).filter(x => x.d <= max).sort((a, b) => a.d - b.d).map(x => x.p)
}
