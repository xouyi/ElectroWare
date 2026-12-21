// Sources:
// https://docs.revrobotics.com/brushless/neo/550 (REV-21-1651; 44.5 mm body, 35 mm diameter; 16 AWG phase wires)
// https://docs.revrobotics.com/brushless/spark-max/gs/wiring (red, black, white motor wires go to SPARK MAX A, B, C)
// Side view, body only (shaft length not given), phase leads leaving the rear (right) edge. Encoder cable not modelled.
import type { DeviceDef } from '../types'

export const neo550: DeviceDef = {
  id: 'neo_550',
  name: 'NEO 550',
  category: 'motor',
  width: 6, // 44.5 mm
  height: 4, // 35 mm
  role: 'motor',
  ports: [
    { id: 'a', label: 'A (red)', kind: 'motor_phase', x: 6, y: 1, awg: [16, 16] },
    { id: 'b', label: 'B (black)', kind: 'motor_phase', x: 6, y: 2, awg: [16, 16] },
    { id: 'c', label: 'C (white)', kind: 'motor_phase', x: 6, y: 3, awg: [16, 16] },
  ],
}
