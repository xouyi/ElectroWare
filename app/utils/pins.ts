import type { DeviceDef } from '../../shared/catalog'

/** Drawn pin size (px) per port: as big as the gap to the nearest neighbour allows, so dense headers never overlap. */
export function pinSizes(def: DeviceDef, cell: number): Map<string, number> {
  return new Map(def.ports.map((port) => {
    const near = Math.min(...def.ports.filter(o => o !== port).map(o => Math.hypot(o.x - port.x, o.y - port.y) * cell))
    return [port.id, Math.max(4, Math.min(14, Math.floor(near - 1.5)))]
  }))
}

/** Distance (px) from each pin to its nearest neighbour, along the wider axis: what decides whether two squares touch. */
export function pinGaps(def: DeviceDef, cell: number): Map<string, number> {
  return new Map(def.ports.map(port => [port.id, Math.min(...def.ports.filter(o => o !== port).map(o => Math.max(Math.abs(o.x - port.x), Math.abs(o.y - port.y)) * cell))]))
}
