import type { ZoneColor } from '../../shared/project'

/** Subsystem presets offered for zones: the name becomes the zone's name, the colour its default. */
export const ZONE_PRESETS: { name: string; color: ZoneColor }[] = [
  { name: 'Swerve', color: 'blue' },
  { name: 'Shooter', color: 'red' },
  { name: 'Intake', color: 'green' },
  { name: 'Elevator', color: 'amber' },
  { name: 'Climber', color: 'violet' },
  { name: 'Kontrol', color: 'cyan' },
  { name: 'Güç', color: 'orange' },
  { name: 'Boş alan', color: 'slate' },
]

export type Arm = { kind: 'zone'; name: string; color: ZoneColor } | { kind: 'note' }

// What the next drag on the canvas draws (null: nothing armed), and the zone or note whose name or text opens for typing.
const armed = ref<Arm | null>(null)
const editing = ref<{ kind: 'zone' | 'note'; id: string } | null>(null)

export function useDraw() {
  return {
    armed,
    editing,
    armZone: (name: string, color: ZoneColor) => { armed.value = { kind: 'zone', name: name === 'Boş alan' ? '' : name, color } },
    armNote: () => { armed.value = { kind: 'note' } },
  }
}
