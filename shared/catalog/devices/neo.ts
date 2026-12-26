// Sources:
// https://docs.revrobotics.com/brushless/neo/v1.1 (REV-21-1650; 58.25 mm body + 35 mm shaft, 60 mm diameter; 12 AWG phase wires)
// https://docs.revrobotics.com/brushless/spark-max/gs/wiring (red, black, white motor wires go to SPARK MAX A, B, C)
// https://www.revrobotics.com/rev-21-1650/ (product photos: the leads leave the rear face)
// Side view, shaft on the left, phase leads leaving the rear (right) edge. The encoder cable is not modelled.
// REV publishes no side drawing: the image is drawn from the dimensions above, with the look of the product photo.
import type { DeviceDef } from '../types'

export const neo: DeviceDef = {
  id: 'neo',
  name: 'NEO Brushless Motor V1.1',
  shortName: 'NEO',
  description: 'REV NEO: SPARK MAX ya da SPARK Flex ile sürülen fırçasız motor.',
  hint: "A, B ve C faz kablolarını tek bir sürücünün aynı harfli uçlarına bağla. Motor PD'ye doğrudan bağlanmaz.",
  descriptionEn: 'REV NEO: brushless motor driven by a SPARK MAX or SPARK Flex.',
  hintEn: 'Connect phase wires A, B and C to the same letters on one controller. The motor never connects to the PD directly.',
  category: 'motor',
  width: 12, // 93 mm
  height: 8, // 60 mm
  image: '/devices/neo.webp',
  role: 'motor',
  // Pins on the rear face edge of public/devices/neo.webp.
  ports: [
    { id: 'a', label: 'A (red)', shortLabel: 'A', kind: 'motor_phase', x: 11.55, y: 3, awg: [12, 12] },
    { id: 'b', label: 'B (black)', shortLabel: 'B', kind: 'motor_phase', x: 11.55, y: 4, awg: [12, 12] },
    { id: 'c', label: 'C (white)', shortLabel: 'C', kind: 'motor_phase', x: 11.55, y: 5, awg: [12, 12] },
  ],
}
