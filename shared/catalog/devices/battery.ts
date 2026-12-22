// Sources:
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/robot-battery.html
//   (12V 18Ah SLA; leads min 6 AWG copper, color coded, Anderson SB connector, Pink/Red SB50 recommended)
// https://frc-radio.vivid-hosting.net/tech-specs/overview (lists MK ES17-12 as an FRC battery)
// MK ES17-12 footprint 181 x 76 mm (MK datasheet). The two ports are the robot-side SB50 contacts.
import type { DeviceDef } from '../types'

export const battery: DeviceDef = {
  id: 'battery',
  name: '12V SLA Battery + SB50',
  shortName: '12V battery',
  description: 'Robotun tek enerji kaynağı: SB50 konnektörlü 12V kurşun-asit akü.',
  hint: "Akünün + ucunu ana şalterin BATT ucuna, − ucunu doğrudan PDH'nin ana − girişine 6 AWG kabloyla bağla.",
  category: 'power',
  width: 23, // 181 mm
  height: 10, // 76 mm
  role: 'battery',
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 23, y: 4, awg: [6, 6] },
    { id: 'neg', label: '-', kind: 'power_neg', x: 23, y: 6, awg: [6, 6] },
  ],
}
