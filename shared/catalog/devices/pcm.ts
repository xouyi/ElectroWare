// Sources:
// https://wiki.penfieldrobotics.com/wiki/images/2/28/PCM-Users-Guide.pdf (copy of the CTRE PCM User's Guide: Weidmuller
//   terminals 16-24 AWG, strip ~3/8 in; 12 V or 24 V solenoids by jumper, 500 mA in total; compressor output 12 V / 17 A;
//   two CAN H and two CAN L ports, no termination resistor; 2.720 x 2.240 in)
// https://s3.amazonaws.com/screensteps_live/exported/Wpilib/2078/7409/2017_Control_System_Hardware.pdf (WPILib, page 6: top-view
//   photo. Left edge from the top: PRESSURE SW x2, COMPRESSOR OUT - then +, channels 0-3 red above black; right edge: CAN yellow,
//   green, yellow, green, channels 7-4 black above red; Vin at the top, red left of black)
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-pneumatics-pcm.html (pressure switch has no polarity;
//   jumper ships at 12 V; compressor extension 18 AWG or larger)
// The guide does not say whether the input and output negatives are common, so no internal group is declared for them.
// Port x/y measured from the photo; the image is our own illustration after it.
import type { DeviceDef, PortDef } from '../types'

const AWG: [number, number] = [16, 24]
const PITCH = 0.5

const channel = (n: number): PortDef[] => {
  const left = n < 4
  const x = left ? 1.55 : 6.45
  const y = 4.55 + 2 * PITCH * (left ? n : 7 - n)
  const at = (first: boolean) => +(first ? y : y + PITCH).toFixed(2)
  return [
    { id: `sol${n}_pos`, label: `${n}+`, shortLabel: String(n), kind: 'power_pos', x, y: at(left), group: `sol${n}`, awg: AWG },
    { id: `sol${n}_neg`, label: `${n}-`, quietLabel: true, kind: 'power_neg', x, y: at(!left), group: `sol${n}`, awg: AWG },
  ]
}

export const pcm: DeviceDef = {
  id: 'pcm',
  name: 'CTRE Pneumatics Control Module',
  abbr: 'PCM',
  description: 'CTRE Pneumatics Control Module: 8 solenoid kanalını ve kompresörü CAN üzerinden sürer; basınç şalteri dolunca kompresörü durdurur.',
  hint: "Vin'i PD'de en çok 20A'lik bir kanala bağla. Kompresör COMPRESSOR OUT'a, basınç şalteri PRESSURE SW'ye, her valf bobini numaralı bir çifte gider. VSOL jumper'ını valflerin gerilimine al.",
  descriptionEn: 'CTRE Pneumatics Control Module: drives 8 solenoid channels and the compressor over CAN; the pressure switch stops the compressor.',
  hintEn: 'Feed Vin from a PD channel of at most 20 A. Compressor to COMPRESSOR OUT, pressure switch to PRESSURE SW, each valve coil to one numbered pair. Set the VSOL jumper to the valves.',
  category: 'control',
  width: 8, // 56.9 mm, widened for the pins
  height: 10, // 69.1 mm, widened for the pins
  image: '/devices/pcm.webp',
  role: 'pneumatics',
  ports: [
    { id: 'pos', label: 'Vin +', shortLabel: '+', kind: 'power_pos', x: 4.72, y: 1.15, awg: AWG },
    { id: 'neg', label: 'Vin -', shortLabel: '−', kind: 'power_neg', x: 5.22, y: 1.15, awg: AWG },
    { id: 'psw_1', label: 'PRESS SW 1', quietLabel: true, kind: 'signal', x: 1.2, y: 2, awg: AWG },
    { id: 'psw_2', label: 'PRESS SW 2', quietLabel: true, kind: 'signal', x: 1.2, y: 2.5, awg: AWG },
    { id: 'comp_neg', label: 'COMP -', shortLabel: '−', kind: 'power_neg', x: 1.2, y: 3, group: 'comp', awg: AWG },
    { id: 'comp_pos', label: 'COMP +', shortLabel: '+', kind: 'power_pos', x: 1.2, y: 3.5, group: 'comp', awg: AWG },
    { id: 'can_h_1', label: 'CANH', shortLabel: 'H', kind: 'can_h', x: 6.8, y: 2, awg: AWG },
    { id: 'can_l_1', label: 'CANL', shortLabel: 'L', kind: 'can_l', x: 6.8, y: 2.5, awg: AWG },
    { id: 'can_h_2', label: 'CANH', shortLabel: 'H', kind: 'can_h', x: 6.8, y: 3, awg: AWG },
    { id: 'can_l_2', label: 'CANL', shortLabel: 'L', kind: 'can_l', x: 6.8, y: 3.5, awg: AWG },
    ...Array.from({ length: 8 }, (_, n) => channel(n)).flat(),
  ],
  internal: [['can_h_1', 'can_h_2'], ['can_l_1', 'can_l_2']],
  labels: [
    { text: 'Vin', x: 4.97, y: 2 },
    { text: 'PRESS SW', x: 2.75, y: 2.25 },
    { text: 'COMP', x: 2.5, y: 3.25 },
    { text: 'CAN', x: 5.7, y: 2.75 },
  ],
}
