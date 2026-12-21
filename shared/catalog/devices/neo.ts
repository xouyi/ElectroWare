// Sources:
// https://docs.revrobotics.com/brushless/neo/v1.1 (REV-21-1650; 58.25 mm body + 35 mm shaft, 60 mm diameter; 12 AWG phase wires)
// https://docs.revrobotics.com/brushless/spark-max/gs/wiring (red, black, white motor wires go to SPARK MAX A, B, C)
// Side view, shaft on the left, phase leads leaving the rear (right) edge. The encoder cable is not modelled.
import type { DeviceDef } from '../types'

export const neo: DeviceDef = {
  id: 'neo',
  name: 'NEO Brushless Motor V1.1',
  category: 'motor',
  width: 12, // 93 mm
  height: 8, // 60 mm
  role: 'motor',
  ports: [
    { id: 'a', label: 'A (red)', kind: 'motor_phase', x: 12, y: 3, awg: [12, 12] },
    { id: 'b', label: 'B (black)', kind: 'motor_phase', x: 12, y: 4, awg: [12, 12] },
    { id: 'c', label: 'C (white)', kind: 'motor_phase', x: 12, y: 5, awg: [12, 12] },
  ],
}
