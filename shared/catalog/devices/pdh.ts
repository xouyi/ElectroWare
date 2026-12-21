// Sources:
// https://docs.revrobotics.com/ion-control/pdh/overview (20 high-current 40A, 3 low-current 15A, 1 switchable; WAGO terminals)
// https://docs.revrobotics.com/ion-control/pdh/specs (ATO/ATC 40A, ATM/APM 15A, wire gauges, 111.1 x 227.1 mm drawing)
// https://docs.revrobotics.com/ion-control/pdh/gs/wiring (wiring diagram: channel numbering, terminal colors, CAN H L H L, TERM switch)
// https://docs.revrobotics.com/rev-hardware-client/ion/power-distribution-hub (low current channels are 20-23)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html (non-switchable fused channels 20-22, "TERM" switch)
// Layout follows the REV drawing in portrait: channels 9..0 down the right edge, 10..19 down the left edge,
// 20..23 below them on the left, CAN and battery input on the bottom edge.
import type { DeviceDef, PortDef, SlotDef } from '../types'

const HIGH_AWG: [number, number] = [8, 24]
const LOW_AWG: [number, number] = [14, 26]
const PITCH = 0.9

const nn = (n: number) => String(n).padStart(2, '0')

function channel(n: number, x: number, yFirst: number, posFirst: boolean, pitch: number, awg: [number, number]): PortDef[] {
  const g = `ch${nn(n)}`
  const pos: PortDef = { id: `${g}_pos`, label: `${n}+`, kind: 'power_pos', x, y: posFirst ? yFirst : yFirst + pitch, group: g, awg }
  const neg: PortDef = { id: `${g}_neg`, label: `${n}-`, kind: 'power_neg', x, y: posFirst ? yFirst + pitch : yFirst, group: g, awg }
  return [pos, neg]
}

const ports: PortDef[] = [
  // Right edge, channel 9 at the top, red terminal above black.
  ...Array.from({ length: 10 }, (_, i) => channel(9 - i, 14, 2 + 2 * i * PITCH, true, PITCH, HIGH_AWG)).flat(),
  // Left edge, channel 10 at the top, black terminal above red.
  ...Array.from({ length: 10 }, (_, i) => channel(10 + i, 0, 2 + 2 * i * PITCH, false, PITCH, HIGH_AWG)).flat(),
  // Low-current block, channel 20 at the top, black above red; 23 is the switched channel.
  ...Array.from({ length: 4 }, (_, i) => channel(20 + i, 0, 21 + i, false, 0.5, LOW_AWG)).flat(),
  { id: 'can_h_1', label: 'H', kind: 'can_h', x: 3, y: 28, awg: LOW_AWG },
  { id: 'can_l_1', label: 'L', kind: 'can_l', x: 3.75, y: 28, awg: LOW_AWG },
  { id: 'can_h_2', label: 'H', kind: 'can_h', x: 4.5, y: 28, awg: LOW_AWG },
  { id: 'can_l_2', label: 'L', kind: 'can_l', x: 5.25, y: 28, awg: LOW_AWG },
  { id: 'main_pos', label: '+', kind: 'power_pos', x: 9.5, y: 28, awg: [4, 18] },
  { id: 'main_neg', label: '-', kind: 'power_neg', x: 11.5, y: 28, awg: [4, 18] },
]

const slots: SlotDef[] = Array.from({ length: 24 }, (_, n) => ({
  id: `ch${nn(n)}`,
  group: `ch${nn(n)}`,
  type: n < 20 ? 'ato' : 'atm',
  // REV allows 20A on a low-current channel only for a single PH/PCM; the general limit is 15A.
  maxAmps: n < 20 ? 40 : 15,
  switched: n === 23,
}))

export const pdh: DeviceDef = {
  id: 'pdh',
  name: 'REV Power Distribution Hub',
  category: 'power',
  width: 14, // 111.1 mm
  height: 28, // 227.1 mm
  image: '/devices/pdh.jpg',
  role: 'pd',
  canTermination: 'switch',
  ports,
  slots,
  internal: [
    ['main_neg', ...slots.map(s => `${s.group}_neg`)],
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
