// Sources:
// https://docs.revrobotics.com/ion-control/ph/overview (REV-11-1852: 16 solenoid channels, one digital pressure switch input,
//   two analog pressure sensor inputs, CAN, 12 V or 24 V solenoid output by a switch)
// https://docs.revrobotics.com/ion-control/ph/specs (4.7-18 V; compressor 15 A; 200 mA per channel; latching WAGO power, CAN and
//   compressor terminals 26-14 AWG, strip 0.33 in; solenoid and digital sensor terminals 24-20 AWG, strip 0.35 in; 4.375 x 1.875 in)
// https://docs.revrobotics.com/ion-control-system/ph/gs/wiring (digital switch has no polarity; the analog port takes signal,
//   power and ground; the hub has no terminating resistor)
// https://frcdocs.wpilib.org/en/latest/_images/ph-subsystem.png (WPILib wiring diagram: every terminal, its order and colours; port x/y
//   are measured from it, and the image is our own illustration after it)
// https://www.revrobotics.com/rev-11-1852/ (top-view product picture)
// The specs do not say whether the input and output negatives are common, so no internal group is declared for them.
import type { DeviceDef, PortDef } from '../types'

const WAGO: [number, number] = [14, 26]
const THIN: [number, number] = [20, 24]

// Channels 7-0 along the top edge, red left of black; 8-15 along the bottom, black left of red.
const PITCH = 0.63
const channel = (n: number): PortDef[] => {
  const top = n < 8
  const left = top ? 4.96 + PITCH * (7 - n) : 5.15 + PITCH * (n - 8)
  const y = top ? 0.9 : 5.1
  const at = (first: boolean) => +(first ? left : left + PITCH / 2).toFixed(2)
  return [
    { id: `sol${n}_pos`, label: `${n}+`, quietLabel: true, kind: 'power_pos', x: at(top), y, group: `sol${n}`, awg: THIN },
    { id: `sol${n}_neg`, label: `${n}-`, quietLabel: true, kind: 'power_neg', x: at(!top), y, group: `sol${n}`, awg: THIN },
  ]
}
const analog = (n: number, x: number): PortDef[] => [
  { id: `analog${n}_gnd`, label: `AN${n} GND`, quietLabel: true, kind: 'power_neg', x, y: 0.48 },
  { id: `analog${n}_5v`, label: `AN${n} 5V`, quietLabel: true, kind: 'power_pos', x, y: 0.8 },
  { id: `analog${n}`, label: `AN${n} S`, quietLabel: true, kind: 'signal', x, y: 1.12 },
]

export const ph: DeviceDef = {
  id: 'ph',
  name: 'REV Pneumatic Hub',
  abbr: 'PH',
  description: 'REV Pneumatic Hub: 16 solenoid kanalını ve kompresörü CAN üzerinden sürer; dijital basınç şalteri ya da analog basınç sensörü okur.',
  hint: "Girişi PD'de en çok 20A'lik bir kanala bağla. Kompresör, basınç şalteri ve her valf bobini kendi numaralı çiftine gider. Gerilim anahtarını (12V/24V) enerji vermeden önce valflere göre ayarla.",
  descriptionEn: 'REV Pneumatic Hub: drives 16 solenoid channels and the compressor over CAN; reads a digital pressure switch or an analog sensor.',
  hintEn: 'Feed it from a PD channel of at most 20 A. Compressor, pressure switch and every valve coil go to their own pair. Set the 12V/24V switch to match the valves before power.',
  category: 'control',
  width: 14, // 111.1 mm
  height: 6, // 47.6 mm
  image: '/devices/ph.webp',
  role: 'pneumatics',
  supply: [4.7, 18],
  ports: [
    { id: 'neg', label: '-', kind: 'power_neg', x: 12.9, y: 1.82, awg: WAGO },
    { id: 'pos', label: '+', kind: 'power_pos', x: 12.9, y: 2.26, awg: WAGO },
    { id: 'can_l_1', label: 'L', kind: 'can_l', x: 12.9, y: 2.7, awg: WAGO },
    { id: 'can_h_1', label: 'H', kind: 'can_h', x: 12.9, y: 3.14, awg: WAGO },
    { id: 'can_l_2', label: 'L', kind: 'can_l', x: 12.9, y: 3.58, awg: WAGO },
    { id: 'can_h_2', label: 'H', kind: 'can_h', x: 12.9, y: 4.02, awg: WAGO },
    { id: 'comp_pos', label: 'COMP +', shortLabel: '+', kind: 'power_pos', x: 1.95, y: 4.95, group: 'comp', awg: WAGO },
    { id: 'comp_neg', label: 'COMP -', shortLabel: '−', kind: 'power_neg', x: 2.43, y: 4.95, group: 'comp', awg: WAGO },
    { id: 'psw_1', label: 'DIGITAL 1', quietLabel: true, kind: 'signal', x: 1.75, y: 0.85, awg: THIN },
    { id: 'psw_2', label: 'DIGITAL 2', quietLabel: true, kind: 'signal', x: 2.07, y: 0.85, awg: THIN },
    ...analog(0, 3.5),
    ...analog(1, 2.83),
    ...Array.from({ length: 16 }, (_, n) => channel(n)).flat(),
  ],
  internal: [['can_h_1', 'can_h_2'], ['can_l_1', 'can_l_2'], ['analog0_5v', 'analog1_5v'], ['analog0_gnd', 'analog1_gnd']],
  labels: [
    { text: 'POWER', x: 11.5, y: 2.04 },
    { text: 'CAN', x: 11.6, y: 3.36 },
    { text: 'COMP', x: 2.2, y: 3.75 },
    { text: 'DIGITAL', x: 1.9, y: 2.05 },
    { text: '1', x: 2.83, y: 1.6 },
    { text: '0', x: 3.5, y: 1.6 },
    { text: 'ANALOG', x: 3.6, y: 2.45 },
    ...Array.from({ length: 16 }, (_, n) => ({ text: String(n), x: +(n < 8 ? 5.12 + PITCH * (7 - n) : 5.31 + PITCH * (n - 8)).toFixed(2), y: n < 8 ? 2.2 : 3.8 })),
  ],
}
