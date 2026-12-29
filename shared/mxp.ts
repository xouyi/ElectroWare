// A board made for the roboRIO's MXP port (navX2) plugs straight onto it: no wire, one place, one way round, and it goes
// where the roboRIO goes. Positions are in cells.
import { catalog } from './catalog'
import { nodeBox, portPosition } from './project'
import type { Project, ProjectNode } from './project'

type Seat = Pick<ProjectNode, 'x' | 'y' | 'rotation'>

export const isMxpBoard = (n: ProjectNode | undefined) => catalog[n?.device ?? '']?.role === 'mxp_board'
const isHost = (n: ProjectNode) => catalog[n.device]?.role === 'controller' && catalog[n.device]!.ports.some(x => x.id === 'mxp')
const mxpAt = (n: ProjectNode) => portPosition(n, catalog[n.device]!, 'mxp')

/** Where `board` sits on `host`: turned like it, connector on connector to the nearest whole cell. */
export function mxpSeat(board: ProjectNode, host: ProjectNode): Seat {
  const from = mxpAt({ ...board, x: 0, y: 0, rotation: host.rotation }), to = mxpAt(host)
  return { x: Math.round(to.x - from.x), y: Math.round(to.y - from.y), rotation: host.rotation }
}

/** The roboRIO this MXP board is plugged onto. */
export function mxpHost(p: Project, id: string): ProjectNode | undefined {
  const board = p.nodes.find(n => n.id === id)
  if (!board || !isMxpBoard(board)) return undefined
  return p.nodes.find((h) => {
    if (!isHost(h)) return false
    const s = mxpSeat(board, h)
    return board.rotation === s.rotation && Math.abs(board.x - s.x) <= 1 && Math.abs(board.y - s.y) <= 1
  })
}

/** The boards plugged onto this roboRIO. */
export const mxpBoards = (p: Project, hostId: string) => p.nodes.filter(n => isMxpBoard(n) && mxpHost(p, n.id)?.id === hostId)

/** A roboRIO whose MXP port is free for this board (its own place counts as free); with `over`, only one the board's middle is on. */
export function freeMxpHost(p: Project, board: ProjectNode, over = false): ProjectNode | undefined {
  if (!isMxpBoard(board)) return undefined
  const b = nodeBox(board), cx = b.x + b.w / 2, cy = b.y + b.h / 2
  return p.nodes.find((h) => {
    if (!isHost(h) || mxpBoards(p, h.id).some(n => n.id !== board.id)) return false
    const r = nodeBox(h)
    return !over || (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h)
  })
}

/** A part put down here: an MXP board over a roboRIO with a free port goes into the port, everything else stays put. */
export function landed(p: Project, n: ProjectNode): ProjectNode {
  const host = freeMxpHost(p, n, true)
  return host ? { ...n, ...mxpSeat(n, host) } : n
}

/** After a change that moved or turned a roboRIO: the boards plugged onto it follow. */
export function carryBoards(before: Project, after: Project): Project {
  let moved = false
  const nodes = after.nodes.map((n) => {
    if (!isMxpBoard(n)) return n
    const was = mxpHost(before, n.id), host = was && after.nodes.find(h => h.id === was.id)
    if (!host || (host.x === was.x && host.y === was.y && host.rotation === was.rotation)) return n
    const s = mxpSeat(n, host)
    if (n.x === s.x && n.y === s.y && n.rotation === s.rotation) return n
    moved = true
    return { ...n, ...s }
  })
  return moved ? { ...after, nodes } : after
}
