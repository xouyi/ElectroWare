/**
 * Side of the square ring around a pin, in canvas px. On screen: a 6 px margin around the pin, at least 18 px across,
 * but never into the neighbouring pin (`gap` is the per-axis distance to its centre) and never inside the ring's own pin.
 */
export function ringSize(pin: number, gap: number, zoom: number): number {
  const want = Math.max(pin + 6 / zoom, 18 / zoom)
  return Math.max(Math.min(want, 2 * gap - pin), pin + 2 / zoom)
}
