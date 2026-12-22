// Sources:
// https://docs.revrobotics.com/ion-control/pdh/overview (20 high-current 40A, 3 low-current 15A, 1 switchable; WAGO terminals)
// https://docs.revrobotics.com/ion-control/pdh/specs (ATO/ATC 40A, ATM/APM 15A, wire gauges, 111.1 x 227.1 mm drawing)
// https://docs.revrobotics.com/ion-control/pdh/gs/wiring (wiring diagram: channel numbering, terminal colors, CAN H L H L, TERM switch)
// https://docs.revrobotics.com/rev-hardware-client/ion/power-distribution-hub (low current channels are 20-23)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html (non-switchable fused channels 20-22, "TERM" switch)
// https://www.revrobotics.com/rev-11-1850/ (top-view product photo; the image is an edit of it with all markings removed)
// Layout follows the REV drawing in portrait: channels 9..0 down the right edge, 10..19 down the left edge,
// 20..23 below them on the left, CAN, TERM switch and battery input along the bottom.
import type { DeviceDef, PortDef, SlotDef } from '../types'

const HIGH_AWG: [number, number] = [8, 24]
const LOW_AWG: [number, number] = [14, 26]
const nn = (n: number) => String(n).padStart(2, '0')

function channel(n: number, x: number, yFirst: number, posFirst: boolean, pitch: number, awg: [number, number]): PortDef[] {
  const g = `ch${nn(n)}`
  const pos: PortDef = { id: `${g}_pos`, label: `${n}+`, kind: 'power_pos', x, y: posFirst ? yFirst : yFirst + pitch, group: g, awg }
  const neg: PortDef = { id: `${g}_neg`, label: `${n}-`, kind: 'power_neg', x, y: posFirst ? yFirst + pitch : yFirst, group: g, awg }
  return [pos, neg]
}

// Port x/y measured from public/devices/pdh.png; each pin sits on its WAGO lever (on the lever's test hole for the
// high-current channels). The levers come in two blocks of five channels per side; `block` takes five channels from
// `first`, counting up on the left edge and down on the right.
const block = (first: number, y0: number, pitch: number, x: number, posFirst: boolean): PortDef[] =>
  Array.from({ length: 5 }, (_, i) => channel(first + (posFirst ? -i : i), x, y0 + 2 * i * pitch, posFirst, pitch, HIGH_AWG)).flat()

const ports: PortDef[] = [
  // Right edge, channel 9 at the top, red terminal above black.
  ...block(9, 2.81, 0.853, 12.55, true),
  ...block(4, 11.71, 0.85, 12.55, true),
  // Left edge, channel 10 at the top, black terminal above red.
  ...block(10, 2.93, 0.846, 1.5, false),
  ...block(15, 11.79, 0.842, 1.5, false),
  // Low-current block, channel 20 at the top, black above red; 23 is the switched channel.
  // The two terminals of a low-current channel are 0.4 cell apart: one "20" beside the pair, polarity by pin colour and on hover.
  ...Array.from({ length: 4 }, (_, i) => channel(20 + i, 1.2, 20.14 + 0.75 * i, false, 0.4, LOW_AWG)
    .map((p): PortDef => p.kind === 'power_pos' ? { ...p, shortLabel: String(20 + i) } : { ...p, quietLabel: true })).flat(),
  // CAN push-in terminals H L H L, wires leaving downward.
  { id: 'can_h_1', label: 'H', kind: 'can_h', x: 3.93, y: 25.5, awg: LOW_AWG },
  { id: 'can_l_1', label: 'L', kind: 'can_l', x: 4.31, y: 25.5, awg: LOW_AWG },
  { id: 'can_h_2', label: 'H', kind: 'can_h', x: 4.71, y: 25.5, awg: LOW_AWG },
  { id: 'can_l_2', label: 'L', kind: 'can_l', x: 5.1, y: 25.5, awg: LOW_AWG },
  { id: 'main_pos', label: '+', kind: 'power_pos', x: 9.21, y: 25.54, awg: [4, 18] },
  { id: 'main_neg', label: '-', kind: 'power_neg', x: 10.89, y: 25.54, awg: [4, 18] },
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
  abbr: 'PDH',
  description: 'REV Power Distribution Hub: akünün gücünü sigortalı kanallarla her yüke dağıtır ve kanal akımlarını CAN üzerinden raporlar.',
  hint: 'Ana girişe ana şalter (+) ve akü (−) gelir. Her yükü kendi kanalının + ve − terminaline bağla, yuvasına uygun sigorta tak. CAN zincirinin ucundaysa sonlandırmayı aç.',
  descriptionEn: 'REV Power Distribution Hub: splits battery power into fused channels for every load and reports channel currents over CAN.',
  hintEn: 'The main input takes the main breaker (+) and battery (−). Wire each load to its channel\'s + and − and fit a matching fuse. Terminate if it ends the CAN chain.',
  category: 'power',
  width: 14, // 111.1 mm
  height: 28, // 227.1 mm
  image: '/devices/pdh.png',
  role: 'pd',
  canTermination: 'switch',
  ports,
  slots,
  labels: [
    { text: 'CAN', x: 4.5, y: 23.75 },
    { text: 'TERM', x: 5.95, y: 23.75 },
    { text: 'BATTERY', x: 10.05, y: 23.25 },
  ],
  internal: [
    ['main_neg', ...slots.map(s => `${s.group}_neg`)],
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
