// Sources (checked 2026-12-29):
// https://www.gobilda.com/6v-servo-power-injector-6-channel-8-15v-input/ (3125-0001-0001: 8-15 V in on an XT30, 6 V out, 24 A in total,
//   six inputs and outputs on 3-pin servo headers; the inputs pass their signal straight on, the outputs are live only while a
//   PWM signal is present; the signal leads in the box have no red wire)
// The product drawing there (40 x 42.5 mm, 2.5 mm pitch) and the printed case: outputs on one edge with - + S from the edge in, inputs
//   on the opposite edge with - and S only, + and - of the power input on the left; the image is our own illustration after them
// https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2 (legal servo power for 2027)
// 2026 FRC Game Manual R621 Table 8-3 (a servo power part is alone on a breaker of at most 20 A), R712 (signals from the robot controller)
// No accepted wire gauge is published for the XT30 input.
import type { DeviceDef, PortDef } from '../types'

const channel = (n: number): PortDef[] => {
  const x = 2.25 + 0.5 * n
  return [
    { id: `in${n}_gnd`, label: `IN${n} GND`, quietLabel: true, kind: 'power_neg', x, y: 8.2 },
    { id: `in${n}`, label: `IN${n} S`, quietLabel: true, kind: 'signal', x, y: 7.2 },
    { id: `servo${n}`, label: `OUT${n} S`, quietLabel: true, kind: 'signal', x, y: 1.3 },
    { id: `servo${n}_pos`, label: `OUT${n} 6V`, quietLabel: true, kind: 'power_pos', x, y: 0.8, group: `servo${n}` },
    { id: `servo${n}_neg`, label: `OUT${n} GND`, quietLabel: true, kind: 'power_neg', x, y: 0.3, group: `servo${n}` },
  ]
}

export const servoInjector: DeviceDef = {
  id: 'servo_injector',
  name: 'goBILDA 6V Servo Power Injector',
  shortName: '6V Injector',
  description: 'goBILDA 6V Servo Power Injector: 6 servonun PWM sinyalini geçirir ve gücünü 12V hattan ürettiği 6V ile kendisi verir (toplam 24A).',
  hint: "XT30 girişini PD'de en çok 20A'lik, başka yükü olmayan bir kanala bağla. IN n'yi Systemcore Smart I/O'ya, servoyu aynı numaralı OUT n'ye tak; GND dış kenarda.",
  descriptionEn: 'goBILDA 6V Servo Power Injector: passes on the PWM signal of 6 servos and powers them with its own 6V made from the 12V line (24 A in total).',
  hintEn: 'Give the XT30 input its own PD channel of at most 20 A. Plug IN n into a Systemcore Smart I/O port and the servo into OUT n of the same number, GND at the outer edge.',
  category: 'power',
  width: 8, // 40 mm, twice the grid scale so the pins can be clicked
  height: 8.5, // 42.5 mm
  image: '/devices/servo_injector.webp',
  role: 'servo_power',
  supply: [8, 15],
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 0.25, y: 3.6 },
    { id: 'neg', label: '-', kind: 'power_neg', x: 0.25, y: 4.9 },
    ...Array.from({ length: 6 }, (_, i) => channel(i + 1)).flat(),
  ],
  labels: [{ text: 'OUT 1-6', x: 4, y: 3.2 }, { text: '6V', x: 4, y: 4.25 }, { text: 'IN 1-6', x: 4, y: 5.3 }],
}
