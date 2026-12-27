import type { ZoneColor } from '../../shared/project'

/** Subsystem presets offered for zones: the name (in the interface language) becomes the zone's name, the colour its default. */
export const ZONE_PRESETS: { name: string; en: string; color: ZoneColor; blank?: boolean }[] = [
  { name: 'Swerve', en: 'Swerve', color: 'blue' },
  { name: 'Shooter', en: 'Shooter', color: 'red' },
  { name: 'Intake', en: 'Intake', color: 'green' },
  { name: 'Elevator', en: 'Elevator', color: 'amber' },
  { name: 'Climber', en: 'Climber', color: 'violet' },
  { name: 'Kontrol', en: 'Control', color: 'cyan' },
  { name: 'Güç', en: 'Power', color: 'orange' },
  { name: 'Boş alan', en: 'Empty zone', color: 'slate', blank: true },
]
export const presetName = (z: (typeof ZONE_PRESETS)[number]) => L(z.name, z.en)
/** The name a zone drawn from this preset starts with. */
export const presetZoneName = (z: (typeof ZONE_PRESETS)[number]) => (z.blank ? '' : presetName(z))

export type Arm = { kind: 'zone'; name: string; color: ZoneColor } | { kind: 'note' }

// What the next drag on the canvas draws (null: nothing armed), and the zone or note whose name or text opens for typing.
const armed = ref<Arm | null>(null)
const editing = ref<{ kind: 'zone' | 'note'; id: string } | null>(null)
// Sticky mode: wires drawn from now on are virtual. Not saved; a reload turns it off.
const virtualMode = ref(false)
// The compact shell: which rail panel is open, and whether taps add to the selection (the Shift of a phone).
const panel = ref<'parts' | 'selection' | 'findings' | null>(null)
const multiSelect = ref(false)

export function useDraw() {
  return {
    armed,
    editing,
    virtualMode,
    panel,
    multiSelect,
    armZone: (name: string, color: ZoneColor) => { armed.value = { kind: 'zone', name, color } },
    armNote: () => { armed.value = { kind: 'note' } },
  }
}
