// Sources:
// https://docs.revrobotics.com/ion-control/accessories/can-terminator-pack (120 ohm resistor, 10 mm board, 22 AWG leads)
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/can-wiring-basics.html (CAN-High yellow, CAN-Low green)
// Modelled as a resistor with a CANH and a CANL lead.
import type { DeviceDef } from '../types'

export const canTerminator: DeviceDef = {
  id: 'can_terminator',
  name: '120 Ω CAN Terminator',
  description: '120 Ω CAN sonlandırıcı: CAN zincirinin ucuna takılan direnç.',
  hint: "Zincirin son cihazından gelen CAN H'yi H'ye, CAN L'yi L'ye bağla. Zincirin iki ucunda da sonlandırma olmalı; roboRIO kendi ucunu sonlandırır.",
  category: 'control',
  width: 2, // 10 mm board, grid minimum
  height: 2,
  role: 'terminator',
  canTermination: 'fixed',
  ports: [
    { id: 'can_h', label: 'H', kind: 'can_h', x: 0, y: 0.5, awg: [22, 22] },
    { id: 'can_l', label: 'L', kind: 'can_l', x: 0, y: 1.5, awg: [22, 22] },
  ],
}
