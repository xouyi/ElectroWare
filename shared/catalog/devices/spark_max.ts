// Sources:
// https://docs.revrobotics.com/brushless/spark-max/specs/power-and-motor-connections (V+ red / V- black; A red, B black, C white; 12 AWG)
// https://docs.revrobotics.com/brushless/spark-max/specs/control-connections
//   (CAN/PWM port on the power side; pins 1,3 CAN High, 2,4 CAN Low; identical pins connected internally)
// https://docs.revrobotics.com/brushless/spark-max/specs (70 x 35 mm body; operating voltage range 5.5-24 V)
// Top view as in REV's power connection figure: power end left (V+ above V-), motor end right (A, B, C).
// The CAN/PWM port sits on the power end toward the V- side, pins 4..1 counted from the V+ side.
import type { DeviceDef } from '../types'

export const sparkMax: DeviceDef = {
  id: 'spark_max',
  name: 'SPARK MAX',
  category: 'control',
  width: 9, // 70 mm
  height: 4, // 35 mm
  image: '/devices/spark_max.jpg',
  role: 'motor_controller',
  supply: [5.5, 24],
  ports: [
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 0, y: 0.75, awg: [12, 12] },
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 0, y: 1.5, awg: [12, 12] },
    { id: 'can_l_2', label: '4 CANL', kind: 'can_l', x: 0, y: 2.25 },
    { id: 'can_h_2', label: '3 CANH', kind: 'can_h', x: 0, y: 2.75 },
    { id: 'can_l_1', label: '2 CANL', kind: 'can_l', x: 0, y: 3.25 },
    { id: 'can_h_1', label: '1 CANH', kind: 'can_h', x: 0, y: 3.75 },
    { id: 'a', label: 'A', kind: 'motor_phase', x: 9, y: 1, awg: [12, 12] },
    { id: 'b', label: 'B', kind: 'motor_phase', x: 9, y: 2, awg: [12, 12] },
    { id: 'c', label: 'C', kind: 'motor_phase', x: 9, y: 3, awg: [12, 12] },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
