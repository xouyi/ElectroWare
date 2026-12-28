// Sources (checked 2026-12-28; the part ships before the 2027 kickoff and has no wiring documentation yet):
// https://www.thethriftybot.com/products/thrifty-powerhub (TTB-0375: 24 channels, ATO breakers, red/black WAGO 2606 levers, M6 screw
//   inputs, logging over CAN and USB-C, 4.75-18 V; 9.138 x 4.611 in; product photo: channel numbers, lever colours, - and + on the cover)
// TTB-0375 drawing, rev A, linked from that page (lever and breaker seat positions, a two-pin header in the lower left corner)
// https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2 (legal for 2027)
// https://www.chiefdelphi.com/t/frc-blog-2027-event-robot-rules-preview-part-2/525524 (input takes up to 0 AWG)
// https://www.revrobotics.com/rev-11-1956/ and REV's MPM specs (the WAGO 2606 series takes 24-8 AWG)
// Portrait, input cover at the top: channels 0..11 down the left edge (red above black), 12..23 down the right (black above red).
// Not published: which pin of the two-pin header is CAN H (drawn on the left here), a built-in terminator (none is assumed) and
// strip lengths. Check all three against the vendor's documentation once it is out.
import type { DeviceDef, PortDef, SlotDef } from '../types'

const AWG: [number, number] = [8, 24]
const nn = (n: number) => String(n).padStart(2, '0')
// Measured in the drawing: two blocks of twelve levers per edge, 0.973 cell apart.
const PITCH = 0.973
const rowY = (row: number) => +((row < 6 ? 4.24 : 16.5) + (row % 6) * 2 * PITCH).toFixed(2)

function channel(n: number): PortDef[] {
  const g = `ch${nn(n)}`, left = n < 12
  const x = left ? 1.3 : 13.65
  const first = rowY(n % 12), second = +(first + PITCH).toFixed(2)
  return [
    { id: `${g}_pos`, label: `${n}+`, kind: 'power_pos', x, y: left ? first : second, group: g, awg: AWG },
    { id: `${g}_neg`, label: `${n}-`, kind: 'power_neg', x, y: left ? second : first, group: g, awg: AWG },
  ]
}

const slots: SlotDef[] = Array.from({ length: 24 }, (_, n) => ({
  id: `ch${nn(n)}`,
  group: `ch${nn(n)}`,
  x: n < 12 ? 5.9 : 9.1,
  y: +((n % 12 < 6 ? 4.5 : 16.77) + (n % 6) * 1.93 + (n < 12 ? 0 : 0.5)).toFixed(2),
  type: 'ato',
  maxAmps: 40,
  switched: false,
}))

export const thriftyPowerhub: DeviceDef = {
  id: 'thrifty_powerhub',
  name: 'Thrifty PowerHub',
  shortName: 'PowerHub',
  description: 'Thrifty PowerHub: akünün gücünü 24 sigortalı kanala dağıtır, kanal akımlarını CAN ya da USB-C üzerinden kaydeder. 2027 sezonu için onaylandı.',
  hint: 'Ana girişe ana şalter (+) ve akü (−) gelir. Her yükü kendi kanalına bağla, yuvasına şalter tak. Tek CAN çifti var: zincire WAGO ile ekle; sonlandırıcısı olduğu yayınlanmadı.',
  descriptionEn: 'Thrifty PowerHub: splits battery power into 24 fused channels and logs channel currents over CAN or USB-C. Approved for the 2027 season.',
  hintEn: 'The main input takes the main breaker (+) and battery (−). Wire each load to its own channel and fit a breaker. One CAN pair: splice it into the chain with WAGOs; no built-in terminator is published.',
  category: 'power',
  width: 15, // 117.1 mm
  height: 30, // 232.1 mm
  image: '/devices/thrifty_powerhub.webp',
  role: 'pd',
  legalFrom: 2027,
  ports: [
    { id: 'main_neg', label: '-', kind: 'power_neg', x: 4.6, y: 0.75, awg: [0, 6] },
    { id: 'main_pos', label: '+', kind: 'power_pos', x: 10.4, y: 0.75, awg: [0, 6] },
    ...Array.from({ length: 24 }, (_, n) => channel(n)).flat(),
    { id: 'can_h', label: 'H', kind: 'can_h', x: 2.25, y: 29.1 },
    { id: 'can_l', label: 'L', kind: 'can_l', x: 2.75, y: 29.1 },
  ],
  slots,
  labels: [{ text: 'CAN', x: 3.9, y: 29.1 }],
  internal: [['main_neg', ...slots.map(s => `${s.group}_neg`)]],
}
