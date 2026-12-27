import { expect, test } from 'bun:test'
import { catalog } from './catalog'
import { swerveRobot } from './engine/fixtures'
import { validate } from './engine/validate'
import { parseClip, pasteClip } from './group'
import { emptyProject, parseProject } from './project'
import { templates } from './templates'

/** Wires each template must come with: a refused `addWire` would leave the count short. */
const WIRES: Record<string, number> = { swerve_module: 4, power_core: 3, photonvision: 3, radio_poe: 1 }

test('four templates in both languages', () => {
  for (const lang of ['tr', 'en'] as const) expect(templates(lang).map(t => t.id)).toEqual(Object.keys(WIRES))
})

test.each(templates('en').map(t => [t.id, t.clip] as const))('%s: catalog parts, whole wires, pastes cleanly', (id, clip) => {
  expect(parseClip(JSON.parse(JSON.stringify(clip)))).toEqual(clip)
  expect(clip.wires).toHaveLength(WIRES[id]!)
  for (const [node, port] of clip.wires.flatMap(w => [w.from, w.to])) {
    expect(catalog[clip.nodes.find(n => n.id === node)!.device]!.ports.map(p => p.id)).toContain(port)
  }
  for (const base of [emptyProject(), swerveRobot()]) {
    // Twice: the second copy must not clash with the first.
    const once = pasteClip(base, clip, { x: 0, y: 0 })
    const twice = pasteClip(once.project, clip, { x: 0, y: 0 })
    const p = parseProject(twice.project)
    for (const list of [p.nodes, p.wires]) expect(new Set(list.map(x => x.id)).size).toBe(list.length)
    expect(p.nodes).toHaveLength(base.nodes.length + 2 * clip.nodes.length)
    expect(p.wires).toHaveLength(base.wires.length + 2 * clip.wires.length)
    expect(twice.nodeIds.map(i => p.nodes.find(n => n.id === i)!.canId)).toEqual(clip.nodes.map(() => undefined))
  }
  // Alone on the canvas, nothing wrong with a wire of the group (parts still waiting for outside power are fine).
  const alone = pasteClip(emptyProject(), clip, { x: 0, y: 0 }).project
  expect(validate(alone).filter(f => f.severity === 'error' && f.wireIds?.length)).toEqual([])
})
