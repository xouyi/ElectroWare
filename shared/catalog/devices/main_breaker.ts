// Sources:
// https://docs.wpilib.org/en/stable/docs/controls-overviews/control-system-hardware.html (Cooper Bussmann 18X, PN 185120F)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html ("Batt" side from battery, "AUX" side to PDH)
// https://www.chiefdelphi.com/uploads/default/original/3X/9/0/9069a1adbf4739455106b3f083f1a67a69c2247a.pdf
//   (Bussmann Series 180 datasheet: surface mount 1.90 x 2.89 in, two 1/4"-28 studs 2.23 in apart)
// Which stud is BATT and which AUX is not shown in the datasheet; BATT is drawn on the top stud.
import type { DeviceDef } from '../types'

export const mainBreaker: DeviceDef = {
  id: 'main_breaker',
  name: '120A Main Circuit Breaker',
  shortName: 'Main breaker',
  description: '120A ana şalter: robotun bütün gücünü açıp kesen tek devre kesici.',
  hint: "Akünün + kablosunu BATT ucuna bağla; AUX ucundan çıkan 6 AWG kabloyu PDH'nin ana + girişine götür.",
  category: 'power',
  width: 6, // 48.3 mm
  height: 9, // 73.4 mm
  role: 'main_breaker',
  ports: [
    { id: 'batt', label: 'BATT', kind: 'power_pos', x: 4.5, y: 1, awg: [6, 6] },
    { id: 'aux', label: 'AUX', kind: 'power_pos', x: 1.25, y: 8, awg: [6, 6] },
  ],
  // Closed breaker: both studs are one net.
  internal: [['batt', 'aux']],
}
