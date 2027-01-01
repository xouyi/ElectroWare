// Sources:
// https://docs.wpilib.org/en/stable/docs/controls-overviews/control-system-hardware.html (Cooper Bussmann 18X, PN 185120F)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html (battery red wire to the breaker,
//   "the second terminal" to the PDH: the page treats the two studs alike; its photos (terminal-lug-REV.jpg) show the
//   studs on opposite corners of the long axis, as drawn here, so the illustration is not mirrored)
// https://www.chiefdelphi.com/uploads/default/original/3X/9/0/9069a1adbf4739455106b3f083f1a67a69c2247a.pdf
//   (Bussmann Series 180 datasheet: surface mount 1.90 x 2.89 in, two 1/4"-28 studs 2.23 in apart)
// Neither source assigns the studs: the breaker is not polarised. BATT and AUX are only names for the two studs here.
// The image is a hand-drawn illustration, not a photo, dimensioned from the datasheet's surface-mount top view
// (48.26 x 73.41 mm body, studs at the top right and bottom left 2.23 in apart, two mounting holes, four cover screws,
// reset lever in the middle) with the red manual trip button of the 185 series. No brand marks.
import type { DeviceDef } from '../types'

export const mainBreaker: DeviceDef = {
  id: 'main_breaker',
  name: '120A Main Circuit Breaker',
  shortName: 'Main breaker',
  description: '120A ana şalter: robotun bütün gücünü açıp kesen tek devre kesici.',
  hint: "Kutupsuzdur: akünün + kablosunu bir saplamaya, PD'nin ana + girişine giden en az 6 AWG kabloyu öbür saplamaya bağla.",
  descriptionEn: '120 A main breaker: the single switch that connects and cuts all robot power.',
  hintEn: 'It has no polarity: battery + goes to one stud, the wire to the PD main + input (6 AWG or thicker) to the other.',
  category: 'power',
  width: 6, // 48.3 mm
  height: 9, // 73.4 mm
  image: '/devices/main_breaker.webp',
  role: 'main_breaker',
  // Pins on the two studs of public/devices/main_breaker.webp. A stud takes a ring lug, so 4 AWG fits as well as 6; the battery's SB50 contacts do not (16-6 AWG).
  ports: [
    { id: 'batt', label: 'BATT', kind: 'power_pos', stud: true, x: 4.6, y: 1.46, awg: [4, 6] },
    { id: 'aux', label: 'AUX', kind: 'power_pos', stud: true, x: 1.45, y: 7.84, awg: [4, 6] },
  ],
  // Closed breaker: both studs are one net.
  internal: [['batt', 'aux']],
}
