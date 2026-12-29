// Sources:
// https://docs.revrobotics.com/rev-crossover-products/servo/spm (REV-11-1144: 12 V in, 7-20 V; six 6 V channels, 15 A in total, 3 A
//   per channel; screw terminals for #6 or M3 ring or fork terminals, 18 AWG or larger; 3-wire PWM inputs; 3.6 x 1.52 in)
// https://www.revrobotics.com/content/docs/REV-11-1144-QS.pdf (12 V power input from the PD, six input and six output channels)
// https://www.revrobotics.com/rev-11-1144/ (photo and FRC wiring example: power at one short end, outputs along one long edge, each
//   input opposite its output; the image is our own illustration after them)
// The order of the three pins is on the case only, not in the documents: ground at the outer edge is assumed.
// 2026 FRC Game Manual R621 Table 8-3 (alone on a breaker of at most 20 A), R712 (its PWM inputs come from the robot controller)
// The 6 V pin of the inputs is left out: REV does not say whether it is connected.
import type { DeviceDef, PortDef } from '../types'

const POWER: [number, number] = [10, 18]

const channel = (n: number): PortDef[] => {
  const x = 3 + 1.35 * n
  return [
    { id: `in${n}_gnd`, label: `IN${n} GND`, quietLabel: true, kind: 'power_neg', x: +x.toFixed(2), y: 4.5 },
    { id: `in${n}`, label: `IN${n} S`, shortLabel: String(n), kind: 'signal', x: +x.toFixed(2), y: 3.9 },
    { id: `servo${n}`, label: `OUT${n} S`, shortLabel: String(n), kind: 'signal', x: +x.toFixed(2), y: 1.4 },
    { id: `servo${n}_pos`, label: `OUT${n} 6V`, quietLabel: true, kind: 'power_pos', x: +x.toFixed(2), y: 0.95, group: `servo${n}` },
    { id: `servo${n}_neg`, label: `OUT${n} GND`, quietLabel: true, kind: 'power_neg', x: +x.toFixed(2), y: 0.5, group: `servo${n}` },
  ]
}

export const servoPowerModule: DeviceDef = {
  id: 'servo_power_module',
  name: 'REV Servo Power Module',
  abbr: 'SPM',
  description: 'REV Servo Power Module: 6 servonun PWM sinyalini geçirir ve gücünü 12V hattan ürettiği 6V ile kendisi verir (toplam 15A).',
  hint: "12V girişini PD'de en çok 20A'lik, başka yükü olmayan bir kanala en az 18 AWG kabloyla bağla. IN n'yi Systemcore Smart I/O'ya, servoyu aynı numaralı OUT n'ye tak.",
  descriptionEn: 'REV Servo Power Module: passes on the PWM signal of 6 servos and powers them with its own 6V made from the 12V line (15 A in total).',
  hintEn: 'Give the 12V input its own PD channel of at most 20 A, 18 AWG or thicker. Plug IN n into a Systemcore Smart I/O port and the servo into OUT n of the same number.',
  category: 'power',
  width: 11, // 91.4 mm
  height: 5, // 38.6 mm
  image: '/devices/servo_power_module.webp',
  role: 'servo_power',
  supply: [7, 20],
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 0.8, y: 1.8, awg: POWER },
    { id: 'neg', label: '-', kind: 'power_neg', x: 0.8, y: 3.2, awg: POWER },
    ...Array.from({ length: 6 }, (_, n) => channel(n)).flat(),
  ],
  labels: [{ text: 'OUT', x: 9.9, y: 2.2 }, { text: 'IN', x: 9.9, y: 2.9 }],
}
