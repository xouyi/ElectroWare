// Sources:
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/pinouts.html (port locations, figure 18)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/dimensions.html (port coordinates in mm)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/can.html (L (GRN) above H (YEL); internal 120 ohm termination)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/rsl-port.html (S above GND)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/wiringpower.html (COMBICON V = positive, C = negative)
// https://www.ni.com/docs/en-US/bundle/roborio-20-specs/page/specs.html (14.6 cm x 14.3 cm)
// Only power, CAN, RSL and Ethernet are modelled; PWM/DIO/AI/relay/MXP headers are left out.
import type { DeviceDef } from '../types'

export const roborio: DeviceDef = {
  id: 'roborio',
  name: 'roboRIO 2.0',
  category: 'control',
  width: 18, // 146 mm
  height: 18, // 143 mm
  image: '/devices/roborio.png',
  role: 'controller',
  canTermination: 'fixed',
  ports: [
    { id: 'pos', label: 'V', kind: 'power_pos', x: 3.75, y: 1.25 },
    { id: 'neg', label: 'C', kind: 'power_neg', x: 3.75, y: 1.75 },
    { id: 'can_l', label: 'L (GRN)', kind: 'can_l', x: 0, y: 2.25 },
    { id: 'can_h', label: 'H (YEL)', kind: 'can_h', x: 0, y: 2.75 },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 11.75, y: 0 },
    { id: 'rsl_s', label: 'S', kind: 'signal', x: 2.75, y: 16.5 },
    { id: 'rsl_gnd', label: 'GND', kind: 'signal', x: 2.75, y: 17 },
  ],
}
