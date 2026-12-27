// Ready-made groups for the palette: parts with the wires among them already drawn, pasted like a copied selection.
// Power and CAN from outside the group are left to the user; CAN ids stay unset.
import type { Clip } from './group'
import { translator } from './i18n'
import type { Lang } from './i18n'
import { addWire, emptyProject } from './project'
import type { PortRef, Project } from './project'

/** `parts`: id, device, x, y (cells). `wires`: pin pairs; `paired` adds the matching − wire. */
function clip(parts: [string, string, number, number][], wires: [PortRef, PortRef, boolean?][]): Clip {
  let p: Project = { ...emptyProject(), nodes: parts.map(([id, device, x, y]) => ({ id, device, x, y, rotation: 0 as const })) }
  for (const [from, to, paired] of wires) p = addWire(p, from, to, !!paired)
  return { kind: 'electroware-selection', version: 1, nodes: p.nodes, wires: p.wires, notes: [] }
}

export function templates(lang: Lang): { id: string; name: string; clip: Clip }[] {
  const L = translator(lang)
  return [
    {
      id: 'swerve_module',
      name: L('Swerve modülü', 'Swerve module'),
      clip: clip(
        [['drive', 'kraken_x60', 0, 0], ['enc', 'cancoder', 12, 3], ['steer', 'kraken_x60', 20, 0]],
        ['h', 'l'].flatMap((s): [PortRef, PortRef][] => [
          [['drive', `can_${s}_2`], ['enc', `can_${s}_1`]],
          [['enc', `can_${s}_2`], ['steer', `can_${s}_1`]],
        ]),
      ),
    },
    {
      id: 'power_core',
      name: L('Güç çekirdeği', 'Power core'),
      clip: clip(
        [['bat', 'battery', 0, 12], ['brk', 'main_breaker', 28, 6], ['pd', 'pdh', 40, 0]],
        [[['bat', 'pos'], ['brk', 'batt']], [['brk', 'aux'], ['pd', 'main_pos']], [['bat', 'neg'], ['pd', 'main_neg']]],
      ),
    },
    {
      id: 'photonvision',
      name: 'PhotonVision',
      clip: clip(
        [['reg', 'zinc_v', 0, 2], ['pi', 'orange_pi_5', 14, 0], ['cam', 'arducam_ov9281', 32, 0]],
        [[['reg', 'out_5v_pos'], ['pi', 'pos'], true], [['pi', 'usb0'], ['cam', 'usb']]],
      ),
    },
    {
      id: 'radio_poe',
      name: L('Radyo + PoE', 'Radio + PoE'),
      clip: clip(
        [['poe', 'poe_injector', 0, 2], ['radio', 'radio', 14, 0]],
        [[['poe', 'poe'], ['radio', 'rio']]],
      ),
    },
  ]
}
