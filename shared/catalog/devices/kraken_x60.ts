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
// Rear view (terminal face): the image is an edit of WCP's rear-end render with the markings removed, so every pin sits on
// its real terminal: V- and V+ on the two large studs, CAN H and L on the two small ones. The real motor has a single CAN
// H/L terminal pair; the two drawn pins per signal are that same terminal, shown side by side so the daisy chain visibly
// enters on one pin and leaves on the other (WCP does not spell out stacking two ring terminals; the bus-tap diagram
// implies it).
import type { DeviceDef } from '../types'

export const krakenX60: DeviceDef = {
  id: 'kraken_x60',
  name: 'Kraken X60 (Talon FX)',
  shortName: 'Kraken X60',
  description: 'Kraken X60: içinde Talon FX sürücüsü olan fırçasız motor; ayrı bir motor sürücüsü gerekmez.',
  hint: "V+ ve V− uçlarını PD'de 40A'lik kendi kanalına bağla. CAN zinciri 1. CANH/CANL çiftinden girer, 2. çiftten sonraki cihaza çıkar.",
  descriptionEn: 'Kraken X60: brushless motor with a built-in Talon FX; no separate motor controller needed.',
  hintEn: 'Give V+ and V− their own 40 A PD channel. The CAN chain comes in on the first CANH/CANL pair and leaves from the second.',
  category: 'motor',
  width: 8, // 60.2 mm diameter, seen from the rear
  height: 9, // 66 mm including the terminal area below the round cap
  image: '/devices/kraken_x60.webp',
  role: 'motor_controller',
  integratedMotor: true,
  // Port x/y measured from public/devices/kraken_x60.webp.
  ports: [
    { id: 'neg', label: 'V-', kind: 'power_neg', stud: true, x: 2.22, y: 6.0, awg: [8, 12] },
    { id: 'pos', label: 'V+', kind: 'power_pos', stud: true, x: 5.78, y: 6.0, awg: [8, 12] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', stud: true, x: 3.0, y: 6.69 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', stud: true, x: 4.62, y: 6.69 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', stud: true, x: 3.38, y: 6.69 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', stud: true, x: 5.0, y: 6.69 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
