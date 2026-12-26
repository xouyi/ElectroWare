// Sources:
// https://docs.revrobotics.com/brushless/neo/550 (REV-21-1651; 44.5 mm body, 35 mm diameter; 16 AWG phase wires)
// https://docs.revrobotics.com/brushless/spark-max/gs/wiring (red, black, white motor wires go to SPARK MAX A, B, C)
// https://www.revrobotics.com/content/cad/REV-21-1651.STEP (REV's CAD model, linked from https://www.revrobotics.com/rev-21-1651/)
// Side view rendered orthographically from the STEP model (no colours in the model: shaft drawn steel, front flange aluminium, can dark grey), shaft on the left.
// The leads leave through the round strain relief on top near the shaft end (CAD model and REV's iso product photo);
// the three phase pins sit at its tip. Encoder cable not modelled.
import type { DeviceDef } from '../types'

export const neo550: DeviceDef = {
  id: 'neo_550',
  name: 'NEO 550',
  description: 'REV NEO 550: SPARK MAX ile sürülen küçük ve hafif fırçasız motor.',
  hint: "A, B ve C faz kablolarını tek bir sürücünün aynı harfli uçlarına bağla. Motor PD'ye doğrudan bağlanmaz.",
  descriptionEn: 'REV NEO 550: small, light brushless motor driven by a SPARK MAX.',
  hintEn: 'Connect phase wires A, B and C to the same letters on one controller. The motor never connects to the PD directly.',
  category: 'motor',
  width: 7, // 56 mm with shaft
  height: 6, // 35 mm body plus the lead strain relief
  image: '/devices/neo_550.webp',
  role: 'motor',
  // Port x/y measured from public/devices/neo_550.webp.
  ports: [
    { id: 'a', label: 'A (red)', shortLabel: 'A', kind: 'motor_phase', x: 1.77, y: 0.55, awg: [16, 16] },
    { id: 'b', label: 'B (black)', shortLabel: 'B', kind: 'motor_phase', x: 2.17, y: 0.55, awg: [16, 16] },
    { id: 'c', label: 'C (white)', shortLabel: 'C', kind: 'motor_phase', x: 2.57, y: 0.55, awg: [16, 16] },
  ],
}
