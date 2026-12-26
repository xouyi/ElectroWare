// Sources:
// https://docs.revrobotics.com/brushless/neo/vortex (REV-21-1652; 79.7 mm docked body, 60 mm footprint;
//   no motor wires, docking connections for motor phases and sensor, docks to a SPARK Flex or Solo Adapter)
// https://revrobotics.com/content/cad/NEO-Vortex-Moter-and-SPARK-Flex-Motor-Controller-with-8mm-Shaft.STEP (REV's CAD
//   model of the docked pair, linked from https://www.revrobotics.com/rev-21-1652/)
// Docking-face view (the face the SPARK Flex covers), rendered orthographically from the STEP model with the SPARK Flex
// parts left out; colours from the model except the white cover part drawn dark grey and the contacts drawn gold.
// The three phase contacts sit on the left, the sensor connector at the bottom. REV does not letter the docking
// contacts (no A/B/C or U/V/W on the page); A/B/C are this catalog's names, top to bottom, matched to the SPARK Flex
// contact each one mates with in the model.
import type { DeviceDef } from '../types'

export const neoVortex: DeviceDef = {
  id: 'neo_vortex',
  name: 'NEO Vortex',
  description: "REV NEO Vortex: SPARK Flex'in doğrudan arkasına takılabilen fırçasız motor.",
  hint: "A, B ve C fazlarını tek bir sürücünün aynı harfli uçlarına bağla. Motor PD'ye doğrudan bağlanmaz.",
  descriptionEn: 'REV NEO Vortex: brushless motor that docks directly onto the back of a SPARK Flex.',
  hintEn: 'Connect phases A, B and C to the same letters on one controller. The motor never connects to the PD directly.',
  category: 'motor',
  width: 8, // 60 mm footprint, docking face
  height: 7, // 50.8 mm narrow side
  image: '/devices/neo_vortex.webp',
  role: 'motor',
  // Port x/y measured from public/devices/neo_vortex.webp.
  ports: [
    { id: 'a', label: 'A', kind: 'motor_phase', x: 1.56, y: 2.04 },
    { id: 'b', label: 'B', kind: 'motor_phase', x: 1.09, y: 3.44 },
    { id: 'c', label: 'C', kind: 'motor_phase', x: 1.56, y: 4.85 },
  ],
}
