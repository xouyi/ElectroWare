// Sources:
// https://docs.revrobotics.com/brushless/neo/vortex (REV-21-1652; 79.7 mm docked body, 60 mm footprint;
//   no motor wires, docking connections for motor phases and sensor, docks to a SPARK Flex or Solo Adapter)
// Side view, shaft on the left, docking face on the right edge. REV does not letter the docking
// contacts (no A/B/C or U/V/W on the page); A/B/C are this catalog's names, matched to the SPARK Flex.
import type { DeviceDef } from '../types'

export const neoVortex: DeviceDef = {
  id: 'neo_vortex',
  name: 'NEO Vortex',
  description: "REV NEO Vortex: SPARK Flex'in doğrudan arkasına takılabilen fırçasız motor.",
  hint: "A, B ve C fazlarını tek bir sürücünün aynı harfli uçlarına bağla. Motor PDH'ye doğrudan bağlanmaz.",
  category: 'motor',
  width: 10, // 79.7 mm
  height: 8, // 60 mm
  role: 'motor',
  ports: [
    { id: 'a', label: 'A', kind: 'motor_phase', x: 10, y: 3 },
    { id: 'b', label: 'B', kind: 'motor_phase', x: 10, y: 4 },
    { id: 'c', label: 'C', kind: 'motor_phase', x: 10, y: 5 },
  ],
}
