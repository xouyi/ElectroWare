// Sources:
// https://datasheet.sic-components.com/CANivore%2520User%2527s%2520Guide.pdf (CTRE CANivore User's Guide, 1/21/2021:
//   USB Type-C; one 4-pin Weidmuller for power and CAN labelled CANL(G), CANH(Y), V+(R), V-(B); USB-powered,
//   V+/V- optional for redundancy; software-selectable 120 ohm termination, default on; 2.17 x 1.55 in)
// https://v6.docs.ctr-electronics.com/en/stable/docs/canivore/canivore-intro.html (V+/V- or USB power)
// Portrait: USB-C on the top edge, the Weidmuller on the bottom edge in label order.
import type { DeviceDef } from '../types'

export const canivore: DeviceDef = {
  id: 'canivore',
  name: 'CTRE CANivore',
  shortName: 'CANivore',
  category: 'control',
  width: 5, // 39.4 mm
  height: 7, // 55.1 mm
  role: 'can_bridge',
  canTermination: 'switch',
  ports: [
    { id: 'usb', label: 'USB-C', kind: 'signal', x: 2.5, y: 0 },
    { id: 'can_l', label: 'CANL', kind: 'can_l', x: 2, y: 7 },
    { id: 'can_h', label: 'CANH', kind: 'can_h', x: 2.5, y: 7 },
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 3, y: 7 },
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 3.5, y: 7 },
  ],
}
