// Sources:
// https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity.md
//   (#6-32 power terminals, #4-40 CAN terminals, 10 AWG power leads, 8-12 AWG usable, 22 AWG twisted CAN)
// https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/integrated-controller.md
//   (wiring diagram: rear end, black above red, yellow above green)
// https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-motor/overview-and-features/physical-specifications.md
//   (4.409 in overall incl. shaft, 2.370 in diameter)
// https://v6.docs.ctr-electronics.com/en/stable/docs/hardware-reference/talonfx/index.html (Red/Black 12V; CANH yellow, CANL green)
// https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity.md
//   (rear-end drawing: one H and one L #4-40 screw terminal; "1 set of" 22 AWG CAN leads; seen from the rear,
//   - left, H and L in the middle below, + right)
// Side view, shaft on the left, terminals on the rear (right) edge. The real motor has a single CAN H/L terminal pair;
// the two drawn pins per signal are that same terminal, shown twice so the daisy chain visibly enters on one pair and
// leaves on the other (WCP does not spell out stacking two ring terminals; the bus-tap diagram implies it).
import type { DeviceDef } from '../types'

export const krakenX60: DeviceDef = {
  id: 'kraken_x60',
  name: 'Kraken X60 (Talon FX)',
  category: 'motor',
  width: 14, // 112 mm
  height: 8, // 60.2 mm
  image: '/devices/kraken_x60.jpg',
  role: 'motor_controller',
  integratedMotor: true,
  ports: [
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 14, y: 4.5, awg: [8, 12] },
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 14, y: 5.5, awg: [8, 12] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 14, y: 6 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 14, y: 6.5 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 14, y: 7 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 14, y: 7.5 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
