// Sources:
// https://store.ctr-electronics.com/content/user-manual/CANCoder%20User's%20Guide.pdf
//   (section 2.2: six through-holes GND, CANL x2, CANH x2, 12V; section 5: 26.9 mm tall housing;
//   02/13/2023 rev., section 1.3: supply voltage 6.0-16.0 V)
// https://v6.docs.ctr-electronics.com/en/stable/docs/hardware-reference/cancoder/index.html (CANH yellow, CANL green)
// Wires leave the bottom edge in the board's hole order.
import type { DeviceDef } from '../types'

export const cancoder: DeviceDef = {
  id: 'cancoder',
  name: 'CANcoder',
  category: 'sensor',
  width: 4, // ~30 mm
  height: 3, // 26.9 mm
  role: 'can_device',
  supply: [6, 16],
  ports: [
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 0.5, y: 3 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 1.25, y: 3 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 1.75, y: 3 },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 2.25, y: 3 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 2.75, y: 3 },
    { id: 'pos', label: '12V', kind: 'power_pos', x: 3.5, y: 3 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
