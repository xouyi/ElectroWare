// Sources:
// https://www.revrobotics.com/rev-41-1097/ (Smart Robot Servo: 4.8-7.4 V, 6 V nominal, 2 A stall at 6 V, 40.2 x 20.0 x 38.0 mm)
// https://docs.revrobotics.com/rev-crossover-products/servo/spm (servos use the standard 3-wire 0.1 in PWM cable)
// 2026 FRC Game Manual R501 (legal servos), R506 (power only from the PWM ports, a Servo Power Module or a Servo Hub)
import type { DeviceDef } from '../types'

export const servo: DeviceDef = {
  id: 'servo',
  name: 'REV Smart Robot Servo',
  shortName: 'Servo',
  description: 'REV Smart Robot Servo: açı ya da sürekli dönüş için küçük PWM servo. 6V ile çalışır, sıkışınca 2A çeker.',
  hint: "3 telli fişi (S, 6V, GND) tek parça olarak roboRIO PWM başlığına, Servo Hub'a ya da Servo Power Module çıkışına tak. VRM ya da PD'den beslenemez.",
  descriptionEn: 'REV Smart Robot Servo: a small PWM servo for angles or continuous rotation. Runs on 6V and draws 2 A when stalled.',
  hintEn: 'Plug the 3-wire connector (S, 6V, GND) into one roboRIO PWM header, Servo Hub channel or Servo Power Module output. It may not be fed from a VRM or the PD.',
  category: 'motor',
  width: 6, // 40.2 mm, widened for the pins
  height: 6, // 38.0 mm, widened for the pins
  image: '/devices/servo.webp',
  role: 'servo',
  supply: [4.8, 7.4],
  stallAmps: 2,
  ports: [
    { id: 'sig', label: 'S', kind: 'signal', x: 0.5, y: 3.4 },
    { id: 'pos', label: '6V', kind: 'power_pos', x: 0.5, y: 4.2 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 0.5, y: 5 },
  ],
}
