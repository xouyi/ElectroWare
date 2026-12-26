// Sources:
// https://web.archive.org/web/20240907055558/https://store.ctr-electronics.com/content/user-manual/VRM%20User%27s%20Guide.pdf
//   (CTRE VRM User's Guide Rev 1.1, 1/17/2016, archived copy of the official CTRE store URL, which is offline; the VRM is
//   discontinued) (section 1: 12Vin on top, red + left of black -; 12V/2A above 12V/500mA on the left, 5V/2A above 5V/500mA on the right,
//    each group four Weidmuller terminals = two red/black pairs; 1.1: 16-24 AWG; 1.3: 2.220 x 2.030 in;
//    section 2: feed from a 20A fused PD supply)
// Each output group has two identical pairs: `<group>_pos`/`_neg` is the first, `_pos_2`/`_neg_2` the second (joined inside).
// The guide does not say whether input and output grounds are common, so no internal group is declared.
// Pair order from the section 1 photo's red/black markings: red above black on the 12V (left) side, black above red on
// the 5V (right) side. The VRM in the REV PDH wiring diagram (https://docs.revrobotics.com/ion-control/pdh/gs/wiring)
// shows the same order. The image is an edit of the guide's section 1 photo with the printed text removed.
import type { DeviceDef, PortDef } from '../types'

const AWG: [number, number] = [16, 24]

const GROUPS = ['out_12v_2a', 'out_12v_500ma', 'out_5v_2a', 'out_5v_500ma']
const PAIR_PITCH = 0.77 // measured between the two pairs of a group on vrm.webp
const pair = (group: string, label: string, x: number, y: number, negFirst: boolean, sfx = ''): PortDef[] => [
  { id: `${group}_pos${sfx}`, label: `${label} +`, shortLabel: '+', kind: 'power_pos', x, y: negFirst ? y + 0.39 : y, group, awg: AWG, ...(sfx ? {} : { maxWires: 2 }) },
  { id: `${group}_neg${sfx}`, label: `${label} -`, shortLabel: '−', kind: 'power_neg', x, y: negFirst ? y : y + 0.39, group, awg: AWG, ...(sfx ? {} : { maxWires: 2 }) },
]
const out = (group: string, label: string, x: number, y: number, negFirst = false): PortDef[] => [
  ...pair(group, label, x, y, negFirst),
  ...pair(group, label, x, y + PAIR_PITCH, negFirst, '_2'),
]

export const vrm: DeviceDef = {
  id: 'vrm',
  name: 'CTRE Voltage Regulator Module',
  description: 'CTRE Voltage Regulator Module: 12V girişten sabit 12V ve 5V çıkışlar (2A ve 500mA) üretir.',
  hint: "Girişini PD'de en çok 20A'lik bir kanala bağla. Sabit 12V ya da 5V isteyen küçük yükleri uygun çıkışın + ve − ucuna bağla.",
  descriptionEn: 'CTRE Voltage Regulator Module: makes fixed 12V and 5V outputs (2 A and 500 mA) from a 12V input.',
  hintEn: 'Feed the input from a PD channel of at most 20 A. Connect small loads that need fixed 12V or 5V to the + and − of the matching output.',
  abbr: 'VRM',
  category: 'power',
  width: 7, // 56.4 mm
  height: 6, // 51.6 mm
  image: '/devices/vrm.webp',
  role: 'regulator',
  // Current limits per output group: User's Guide, section 1.
  outputs: [
    { group: 'out_12v_2a', volts: 12, maxAmps: 2 }, { group: 'out_12v_500ma', volts: 12, maxAmps: 0.5 },
    { group: 'out_5v_2a', volts: 5, maxAmps: 2 }, { group: 'out_5v_500ma', volts: 5, maxAmps: 0.5 },
  ],
  // Port x/y measured from public/devices/vrm.webp: pins sit on each group's two terminal pairs.
  ports: [
    { id: 'pos', label: '12Vin +', shortLabel: '+', kind: 'power_pos', x: 3.32, y: 0.71, group: 'in', awg: AWG },
    { id: 'neg', label: '12Vin -', shortLabel: '−', kind: 'power_neg', x: 3.68, y: 0.71, group: 'in', awg: AWG },
    ...out('out_12v_2a', '12V/2A', 0.93, 1.68),
    ...out('out_12v_500ma', '12V/500mA', 0.93, 3.21),
    ...out('out_5v_2a', '5V/2A', 6.04, 1.68, true),
    ...out('out_5v_500ma', '5V/500mA', 6.04, 3.21, true),
  ],
  internal: GROUPS.flatMap(g => [[`${g}_pos`, `${g}_pos_2`], [`${g}_neg`, `${g}_neg_2`]]),
  labels: [
    { text: '12V', x: 1.3, y: 1.2 },
    { text: '5V', x: 5.7, y: 1.2 },
    { text: '2A', x: 2.6, y: 2.3 },
    { text: '0.5A', x: 2.75, y: 3.6 },
    { text: '2A', x: 4.4, y: 2.3 },
    { text: '0.5A', x: 4.25, y: 3.6 },
    { text: 'IN', x: 3.5, y: 2.2 },
  ],
  groupLabels: { in: '12V IN', out_12v_2a: '12V 2A', out_12v_500ma: '12V 500mA', out_5v_2a: '5V 2A', out_5v_500ma: '5V 500mA' },
}
