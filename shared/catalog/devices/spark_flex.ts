// Sources:
// https://docs.revrobotics.com/brushless/spark-flex/spark-flex-feature-description/power-and-motor-connections
//   (+ red / - black 12 AWG power wires; docks directly onto the NEO Vortex, no motor wires)
// https://docs.revrobotics.com/brushless/spark-flex/spark-flex-feature-description/control-connections
//   (two 1x3 CAN/PWM connectors, yellow CANH, green CANL; matching wires connected internally)
// https://docs.revrobotics.com/brushless/neo/vortex ("docking connections for motor phases and sensor")
// https://docs.revrobotics.com/brushless/spark-flex/specs (28.2 mm body, 60 mm footprint, 12 AWG power, 26 AWG control)
// Side view: docking face on the left, wires leaving the right edge. A/B/C stand for the docking contacts, which carry
// the phases but are not lettered by REV.
import type { DeviceDef } from '../types'

export const sparkFlex: DeviceDef = {
  id: 'spark_flex',
  name: 'SPARK Flex',
  category: 'control',
  width: 4, // 28.2 mm
  height: 8, // 60 mm
  role: 'motor_controller',
  ports: [
    { id: 'a', label: 'A', kind: 'motor_phase', x: 0, y: 3 },
    { id: 'b', label: 'B', kind: 'motor_phase', x: 0, y: 4 },
    { id: 'c', label: 'C', kind: 'motor_phase', x: 0, y: 5 },
    { id: 'pos', label: '+', kind: 'power_pos', x: 4, y: 1.5, awg: [12, 12] },
    { id: 'neg', label: '-', kind: 'power_neg', x: 4, y: 2.5, awg: [12, 12] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 4, y: 4 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 4, y: 4.5 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 4, y: 5.5 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 4, y: 6 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
