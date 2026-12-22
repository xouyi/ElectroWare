// Sources:
// https://docs.wcproducts.com/welcome/electronics/kraken-x44/kraken-x44-+-talonfx/overview-and-features/wiring-and-modularity.md
//   (same #6-32 power / #4-40 CAN terminals and 10 AWG / 22 AWG leads as the Kraken X60)
// https://docs.wcproducts.com/welcome/electronics/kraken-x44/kraken-x44-motor/overview-and-features/physical-specifications.md
//   (4.408 in overall incl. shaft, 1.732 in diameter)
// https://v6.docs.ctr-electronics.com/en/stable/docs/hardware-reference/talonfx/index.html (Red/Black 12V; CANH yellow, CANL green)
// Terminal order follows the Kraken X60 integrated-controller diagram (same Talon FX rear end).
// A single CAN H/L terminal pair, drawn twice (in and out of the daisy chain) as on the Kraken X60.
import type { DeviceDef } from '../types'

export const krakenX44: DeviceDef = {
  id: 'kraken_x44',
  name: 'Kraken X44 (Talon FX)',
  description: 'Kraken X44: içinde Talon FX sürücüsü olan kısa fırçasız motor; ayrı bir motor sürücüsü gerekmez.',
  hint: "V+ ve V− uçlarını PDH'de kendi sigortalı kanalına bağla. CAN zinciri 1. CANH/CANL çiftinden girer, 2. çiftten sonraki cihaza çıkar.",
  category: 'motor',
  width: 14, // 112 mm
  height: 6, // 44 mm
  role: 'motor_controller',
  integratedMotor: true,
  ports: [
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 14, y: 2.5, awg: [10, 10] },
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 14, y: 3.5, awg: [10, 10] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 14, y: 4 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 14, y: 4.5 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 14, y: 5 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 14, y: 5.5 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
