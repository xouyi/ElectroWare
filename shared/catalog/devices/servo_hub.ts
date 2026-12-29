// Sources:
// https://docs.revrobotics.com/rev-crossover-products/servo/servo-hub (REV-11-1855: 7-15 V in, 6 channels, 15 A in total, 3 A per
//   channel; latching WAGO terminals 26-14 AWG, strip 0.31-0.355 in; 85.7 x 47.6 mm)
// https://docs.revrobotics.com/rev-crossover-products/servo/servo-hub/servo-hub-wiring (ground pin at the outer edge, signal nearest
//   the centre; ports 0, 1, 2 are mirrored by 3, 4, 5)
// https://www.revrobotics.com/rev-11-1855/ (top-view render: terminal block at the bottom, H L H L + -; port x/y measured from it,
//   the image is our own illustration after it)
// 2026 FRC Game Manual R621 Table 8-3 (alone on a breaker of at most 20 A), R715 (on a CAN bus of the robot controller itself)
// The USB-C and RS-485 connectors are left out.
import type { DeviceDef, PortDef } from '../types'

const WAGO: [number, number] = [14, 26]

// Ports 0-2 down the left edge, 3-5 up the right edge.
const servo = (n: number): PortDef[] => {
  const left = n < 3
  const y = [2.63, 4.25, 5.88][left ? n : 5 - n]!
  const x = (row: number) => +(left ? 0.55 + 0.32 * row : 5.45 - 0.32 * row).toFixed(2)
  return [
    { id: `servo${n}_neg`, label: `${n} GND`, quietLabel: true, kind: 'power_neg', x: x(0), y, group: `servo${n}` },
    { id: `servo${n}_pos`, label: `${n} 6V`, quietLabel: true, kind: 'power_pos', x: x(1), y, group: `servo${n}` },
    { id: `servo${n}`, label: `${n} S`, quietLabel: true, kind: 'signal', x: x(2), y },
  ]
}

export const servoHub: DeviceDef = {
  id: 'servo_hub',
  name: 'REV Servo Hub',
  shortName: 'Servo Hub',
  description: 'REV Servo Hub: CAN üzerinden yönetilen 6 kanallı servo sürücüsü; servoları 12V hattan beslenen kendi çıkışından çalıştırır (toplam 15A).',
  hint: "+/−'yi PD'de en çok 20A'lik, başka yükü olmayan bir kanala bağla. CAN bir çiftten girer, diğerinden çıkar. Her servonun 3'lü fişini bir kanala tak; GND dış kenarda.",
  descriptionEn: 'REV Servo Hub: a 6-channel servo controller on CAN that powers the servos from its own output, fed from 12V (15 A in total).',
  hintEn: 'Give +/− their own PD channel of at most 20 A. CAN enters on one pair and leaves on the other. Plug each 3-wire servo lead into a channel, GND at the outer edge.',
  category: 'power',
  width: 6, // 47.6 mm
  height: 11, // 85.7 mm
  image: '/devices/servo_hub.webp',
  role: 'servo_power',
  supply: [7, 15],
  ports: [
    { id: 'can_h_1', label: 'H', kind: 'can_h', x: 1.81, y: 10.2, awg: WAGO },
    { id: 'can_l_1', label: 'L', kind: 'can_l', x: 2.25, y: 10.2, awg: WAGO },
    { id: 'can_h_2', label: 'H', kind: 'can_h', x: 2.7, y: 10.2, awg: WAGO },
    { id: 'can_l_2', label: 'L', kind: 'can_l', x: 3.15, y: 10.2, awg: WAGO },
    { id: 'pos', label: '+', kind: 'power_pos', x: 3.59, y: 10.2, awg: WAGO },
    { id: 'neg', label: '-', kind: 'power_neg', x: 4.04, y: 10.2, awg: WAGO },
    ...Array.from({ length: 6 }, (_, n) => servo(n)).flat(),
  ],
  internal: [['can_h_1', 'can_h_2'], ['can_l_1', 'can_l_2']],
  labels: [
    ...Array.from({ length: 6 }, (_, n) => ({ text: String(n), x: n < 3 ? 1.9 : 4.1, y: [2.63, 4.25, 5.88][n < 3 ? n : 5 - n]! })),
    { text: 'CAN', x: 2.4, y: 8.8 },
    { text: 'POWER', x: 4.1, y: 8.8 },
  ],
}
