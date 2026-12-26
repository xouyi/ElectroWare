// Sources:
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/robot-battery.html
//   (12V 18Ah SLA; leads min 6 AWG copper, color coded, Anderson SB connector, Pink/Red SB50 recommended)
// https://frc-radio.vivid-hosting.net/tech-specs/overview (lists MK ES17-12 as an FRC battery)
// https://revrobotics.com/content/docs/ES17-12_User_Guide.pdf (MK ES17-12 datasheet as hosted by REV: top view 181 x 76 mm,
//   F3 tab terminals in the two corner pockets of one long side, - at the left end, + at the right end)
// The two ports are the robot-side SB50 contacts. The image is a hand-drawn illustration, not a photo: the battery top
// face drawn from the datasheet's top view (about 70% scale so the leads and connector fit the 23 x 10 box), 6 AWG red
// and black leads from the tabs to a red SB50 housing on the right (WPILib recommends red SB50), no brand marks.
import type { DeviceDef } from '../types'

export const battery: DeviceDef = {
  id: 'battery',
  name: '12V SLA Battery + SB50',
  shortName: '12V battery',
  description: 'Robotun tek enerji kaynağı: SB50 konnektörlü 12V kurşun-asit akü.',
  hint: "Akünün + ucunu ana şalterin BATT ucuna, − ucunu doğrudan PD'nin ana − girişine 6 AWG kabloyla bağla.",
  descriptionEn: 'The robot\'s only power source: a 12V lead-acid battery with an SB50 connector.',
  hintEn: 'Run 6 AWG from battery + to the BATT stud of the main breaker, and from battery − straight to the PD main − input.',
  category: 'power',
  width: 23, // 181 mm
  height: 10, // 76 mm
  image: '/devices/battery.webp',
  role: 'battery',
  // Pins on the two SB50 contacts of public/devices/battery.webp.
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 22.2, y: 4, awg: [6, 6] },
    { id: 'neg', label: '-', kind: 'power_neg', x: 22.2, y: 6, awg: [6, 6] },
  ],
}
