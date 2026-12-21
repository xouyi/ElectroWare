// Sources:
// https://docs.revrobotics.com/ion-control/mpm/overview (REV-11-1956: 6 output channels, ATM fuses; hero photo: channels
//   numbered 0 nearest the input to 5, red output terminal before black, input + left of -)
// https://docs.revrobotics.com/ion-control/mpm/specs (input 24-8 AWG; latching WAGO outputs 26-16 AWG; 40A total)
// https://www.revrobotics.com/rev-11-1956/ (15A per channel, 40A device; 3.375 x 1.875 in; WAGO 2606 input, 2601 outputs)
// https://www.revrobotics.com/rev-11-1956/ top-view product photo: same order (5 at the top, red housing above black, input + left).
// Portrait: input on the bottom edge, outputs down the right edge, channel 5 at the top.
import type { DeviceDef, PortDef, SlotDef } from '../types'

const OUT_AWG: [number, number] = [16, 26]
const IN_AWG: [number, number] = [8, 24]

const nn = (n: number) => String(n).padStart(2, '0')

const ports: PortDef[] = [
  { id: 'pos', label: '+', kind: 'power_pos', x: 3, y: 11, awg: IN_AWG },
  { id: 'neg', label: '-', kind: 'power_neg', x: 4, y: 11, awg: IN_AWG },
  ...Array.from({ length: 6 }, (_, i): PortDef[] => {
    const n = 5 - i, g = `ch${nn(n)}`
    return [
      { id: `${g}_pos`, label: `${n}+`, kind: 'power_pos', x: 6, y: 1 + i, group: g, awg: OUT_AWG },
      { id: `${g}_neg`, label: `${n}-`, kind: 'power_neg', x: 6, y: 1.5 + i, group: g, awg: OUT_AWG },
    ]
  }).flat(),
]

const slots: SlotDef[] = Array.from({ length: 6 }, (_, n) => ({
  id: `ch${nn(n)}`, group: `ch${nn(n)}`, type: 'atm', maxAmps: 15, switched: false,
}))

export const mpm: DeviceDef = {
  id: 'mpm',
  name: 'REV Mini Power Module',
  shortName: 'MPM',
  category: 'power',
  width: 6, // 47.6 mm
  height: 11, // 85.7 mm
  role: 'sub_pd',
  ports,
  slots,
  internal: [['neg', ...slots.map(s => `${s.group}_neg`)]],
}
