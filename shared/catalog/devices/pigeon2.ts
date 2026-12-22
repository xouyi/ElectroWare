// Sources:
// https://store.ctr-electronics.com/content/user-manual/Pigeon2%20User's%20Guide.pdf
//   (1.77 x 1.77 in; one 22 AWG power pair red Vdd / black ground; two 22 AWG CAN pairs, the two yellow
//   (CANH) and the two green (CANL) wires are electrically common; 02/13/2023 rev., section 1.3: supply voltage 6.0-28.0 V)
// Lead exit position is not specified; all leads are drawn on the bottom edge.
import type { DeviceDef } from '../types'

export const pigeon2: DeviceDef = {
  id: 'pigeon2',
  name: 'Pigeon 2.0',
  category: 'sensor',
  width: 6, // 45 mm
  height: 6,
  role: 'can_device',
  supply: [6, 28],
  ports: [
    { id: 'pos', label: 'Vdd', kind: 'power_pos', x: 0.5, y: 6, awg: [22, 22] },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 1.25, y: 6, awg: [22, 22] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 2.25, y: 6, awg: [22, 22] },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 3, y: 6, awg: [22, 22] },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 4.25, y: 6, awg: [22, 22] },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 5, y: 6, awg: [22, 22] },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
