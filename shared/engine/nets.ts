import { catalog } from '../catalog'
import type { DeviceDef } from '../catalog'
import type { PortRef, Project } from '../project'

export interface Nets {
  of(ref: PortRef): number
  ports(net: number): PortRef[]
}

const key = (r: PortRef) => `${r[0]}\u0000${r[1]}`

/**
 * Union-find over every port of every node: wires and each device's `internal` groups are joined.
 * `skipInternal` leaves a device's internal groups apart (used to split the PD's shared negative bus).
 */
export function buildNets(p: Project, skipInternal?: (def: DeviceDef) => boolean): Nets {
  const index = new Map<string, number>()
  const refs: PortRef[] = []
  for (const n of p.nodes) {
    for (const port of catalog[n.device]?.ports ?? []) {
      index.set(key([n.id, port.id]), refs.length)
      refs.push([n.id, port.id])
    }
  }
  const parent = refs.map((_, i) => i)
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!
    return i
  }
  const join = (a: PortRef, b: PortRef) => {
    const i = index.get(key(a)), j = index.get(key(b))
    if (i !== undefined && j !== undefined) parent[find(i)] = find(j)
  }
  for (const n of p.nodes) {
    const def = catalog[n.device]
    if (!def || skipInternal?.(def)) continue
    for (const group of def.internal ?? []) for (const id of group.slice(1)) join([n.id, group[0]!], [n.id, id])
  }
  for (const w of p.wires) join(w.from, w.to)

  const members = new Map<number, PortRef[]>()
  refs.forEach((r, i) => members.set(find(i), [...(members.get(find(i)) ?? []), r]))
  let unknown = -1
  return {
    // A missing port gets its own id so two missing ports never look connected.
    of: r => { const i = index.get(key(r)); return i === undefined ? unknown-- : find(i) },
    ports: net => members.get(net) ?? [],
  }
}
