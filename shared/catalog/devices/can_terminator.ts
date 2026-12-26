// Sources:
// https://docs.revrobotics.com/ion-control/accessories/can-terminator-pack (120 ohm resistor, 10 mm board, 22 AWG leads)
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/can-wiring-basics.html (CAN-High yellow, CAN-Low green)
// https://2227700800-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FhYImTnzBVrovYdNTo9N8%2Fuploads%2FGkH6jRpnEEGEens56VHB%2FREV-11-3324_TOP_FINAL.png?alt=media&token=735fb1ea-2961-4968-bfe2-1fc8b9379e3c
//   (REV's top-view photo on the docs page above: the yellow lead on pad P1, the green lead on P2)
// Modelled as a resistor with a CANH and a CANL lead. The image is the board from REV's photo, turned so the leads leave
// to the left, with the twisted leads cut short; the pins sit on the lead ends.
import type { DeviceDef } from '../types'

export const canTerminator: DeviceDef = {
  id: 'can_terminator',
  name: '120 Ω CAN Terminator',
  shortName: 'CAN term.',
  description: '120 Ω CAN sonlandırıcı: CAN zincirinin ucuna takılan direnç.',
  hint: "Zincirin son cihazından gelen CAN H'yi H'ye, CAN L'yi L'ye bağla. Zincirin iki ucunda da sonlandırma olmalı; roboRIO kendi ucunu sonlandırır.",
  descriptionEn: '120 Ω CAN terminator: the resistor at the end of the CAN chain.',
  hintEn: 'Connect CAN H from the last device to H and CAN L to L. Both ends of the chain need termination; the roboRIO terminates its own end.',
  category: 'control',
  width: 2, // 10 mm board, grid minimum
  height: 2,
  image: '/devices/can_terminator.webp',
  role: 'terminator',
  canTermination: 'fixed',
  ports: [
    { id: 'can_h', label: 'H', kind: 'can_h', x: 0.12, y: 0.65, awg: [22, 22] },
    { id: 'can_l', label: 'L', kind: 'can_l', x: 0.12, y: 1.27, awg: [22, 22] },
  ],
}
