// Sources:
// https://datasheet.sic-components.com/VRM%2520User%2527s%2520Guide.pdf (CTRE VRM User's Guide Rev 1.1, 1/17/2016;
//   the ctr-electronics.com copy is no longer online)
//   (section 1: 12Vin on top, red + left of black -; 12V/2A above 12V/500mA on the left, 5V/2A above 5V/500mA on the right,
//    each group four Weidmuller terminals = two red/black pairs; 1.1: 16-24 AWG; 1.3: 2.220 x 2.030 in;
//    section 2: feed from a 20A fused PD supply)
// Each output group has two identical pairs; one pair is modelled per group and takes two wires.
// The guide does not say whether input and output grounds are common, so no internal group is declared.
// Red above black inside each pair is read from the photo on the left side; the right side is assumed to match.
import type { DeviceDef, PortDef } from '../types'

const AWG: [number, number] = [16, 24]

const out = (group: string, label: string, x: number, y: number): PortDef[] => [
  { id: `${group}_pos`, label: `${label} +`, kind: 'power_pos', x, y, group, awg: AWG, maxWires: 2 },
  { id: `${group}_neg`, label: `${label} -`, kind: 'power_neg', x, y: y + 0.5, group, awg: AWG, maxWires: 2 },
]

export const vrm: DeviceDef = {
  id: 'vrm',
  name: 'CTRE Voltage Regulator Module',
  shortName: 'VRM',
  category: 'power',
  width: 7, // 56.4 mm
  height: 6, // 51.6 mm
  role: 'regulator',
  ports: [
    { id: 'pos', label: '12Vin +', kind: 'power_pos', x: 3, y: 0, awg: AWG },
    { id: 'neg', label: '12Vin -', kind: 'power_neg', x: 4, y: 0, awg: AWG },
    ...out('out_12v_2a', '12V/2A', 0, 1.5),
    ...out('out_12v_500ma', '12V/500mA', 0, 3.5),
    ...out('out_5v_2a', '5V/2A', 7, 1.5),
    ...out('out_5v_500ma', '5V/500mA', 7, 3.5),
  ],
}
