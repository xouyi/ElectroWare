// Sources:
// https://docs.wcproducts.com/welcome/electronics/kraken-x44/kraken-x44-+-talonfx/overview-and-features/wiring-and-modularity.md
//   (same #6-32 power / #4-40 CAN terminals and 10 AWG / 22 AWG leads as the Kraken X60)
// https://docs.wcproducts.com/welcome/electronics/kraken-x44/kraken-x44-motor/overview-and-features/physical-specifications.md
//   (4.408 in overall incl. shaft, 1.732 in diameter)
// https://v6.docs.ctr-electronics.com/en/stable/docs/hardware-reference/talonfx/index.html (Red/Black 12V; CANH yellow, CANL green)
// https://2359625104-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FR9cY14Bki2Dxl9M3KzOO%2Fuploads%2Fko1WdfqnYgZLosTCDnGc%2FKraken%20X44%20-%20Wiring%20%26%20Modularity.svg?alt=media&token=7bc2bd24-861c-4c7a-8745-13b1633718fc
//   (WCP's straight rear-end render on the wiring page above: - left, H and L lower middle, + right; used as the image
//   after cut-out, with WCP's printed marks)
// Rear view (terminal face), as on the Kraken X60: every pin sits on its real terminal. A single CAN H/L terminal pair,
// drawn twice side by side (in and out of the daisy chain).
import type { DeviceDef } from '../types'

export const krakenX44: DeviceDef = {
  id: 'kraken_x44',
  name: 'Kraken X44 (Talon FX)',
  shortName: 'Kraken X44',
  description: 'Kraken X44: içinde Talon FX sürücüsü olan kısa fırçasız motor; ayrı bir motor sürücüsü gerekmez.',
  hint: "V+ ve V− uçlarını PD'de kendi sigortalı kanalına bağla. CAN zinciri 1. CANH/CANL çiftinden girer, 2. çiftten sonraki cihaza çıkar.",
  descriptionEn: 'Kraken X44: short brushless motor with a built-in Talon FX; no separate motor controller needed.',
  hintEn: 'Give V+ and V− their own fused PD channel. The CAN chain comes in on the first CANH/CANL pair and leaves from the second.',
  category: 'motor',
  width: 6, // 44 mm diameter, seen from the rear
  height: 7, // about 49 mm including the terminal area below the round cap
  image: '/devices/kraken_x44.webp',
  role: 'motor_controller',
  integratedMotor: true,
  // Port x/y measured from public/devices/kraken_x44.webp.
  ports: [
    { id: 'neg', label: 'V-', kind: 'power_neg', stud: true, x: 1.5, y: 4.55, awg: [10, 10] },
    { id: 'pos', label: 'V+', kind: 'power_pos', stud: true, x: 4.5, y: 4.55, awg: [10, 10] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', stud: true, x: 2.02, y: 5.3 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', stud: true, x: 3.57, y: 5.3 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', stud: true, x: 2.38, y: 5.3 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', stud: true, x: 3.93, y: 5.3 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
