// Sources:
// https://docs.revrobotics.com/brushless/spark-max/specs/power-and-motor-connections (V+ red / V- black; A red, B black, C white; 12 AWG)
// https://docs.revrobotics.com/brushless/spark-max/specs/control-connections
//   (CAN/PWM port on the power side; pins 1,3 CAN High, 2,4 CAN Low; identical pins connected internally)
// https://docs.revrobotics.com/brushless/spark-max/specs (70 x 35 mm body; operating voltage range 5.5-24 V)
// Top view as in REV's power connection figure: power end left (V+ above V-), motor end right (A, B, C).
// The CAN/PWM port sits in the power end face above the V- wire, pins 4..1 counted from the V+ side (pinout figure).
// It is not visible from above, so its pins are drawn as a column on the left (power end) edge, in that order from the
// V+ side, straddling the V- wire: about 7 px apart (far wider than the real 1.25 mm pitch) so each one can be clicked,
// and at least 5 px off the V+ and V- leads so neither power wire passes over a CAN pin. The positions are schematic,
// not measured. The image is drawn from REV's power connection figure with the text removed.
import type { DeviceDef } from '../types'

export const sparkMax: DeviceDef = {
  id: 'spark_max',
  name: 'SPARK MAX',
  description: 'REV SPARK MAX: NEO ve NEO 550 gibi fırçasız motorları süren motor sürücüsü.',
  hint: "V+ ve V− uçlarını PD'de kendi sigortalı kanalına bağla. Motorun A, B, C fazlarını aynı harfli uçlara bağla. CAN bir çiftten girer, diğerinden çıkar.",
  descriptionEn: 'REV SPARK MAX: motor controller for brushless motors such as NEO and NEO 550.',
  hintEn: 'Give V+ and V− their own fused PD channel. Connect motor phases A, B, C to the same letters. CAN comes in on one pair and leaves on the other.',
  category: 'control',
  width: 9, // 70 mm
  height: 4, // 35 mm
  image: '/devices/spark_max.webp',
  role: 'motor_controller',
  supply: [5.5, 24],
  brushedOutputs: ['a', 'b'], // https://docs.revrobotics.com/brushless/spark-max/gs/wiring
  // Power and phase x/y measured from public/devices/spark_max.webp (wire positions from REV's power connection figure).
  ports: [
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 0.85, y: 1.45, awg: [12, 12] },
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 0.85, y: 2.57, awg: [12, 12] },
    { id: 'can_l_2', label: '4 CANL', kind: 'can_l', x: 0, y: 1.8 },
    { id: 'can_h_2', label: '3 CANH', kind: 'can_h', x: 0, y: 2.25 },
    { id: 'can_l_1', label: '2 CANL', kind: 'can_l', x: 0, y: 2.9 },
    { id: 'can_h_1', label: '1 CANH', kind: 'can_h', x: 0, y: 3.4 },
    { id: 'a', label: 'A', kind: 'motor_phase', x: 8.15, y: 1.21, awg: [12, 12] },
    { id: 'b', label: 'B', kind: 'motor_phase', x: 8.15, y: 1.98, awg: [12, 12] },
    { id: 'c', label: 'C', kind: 'motor_phase', x: 8.15, y: 2.71, awg: [12, 12] },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
