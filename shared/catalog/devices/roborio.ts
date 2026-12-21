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
  // Square box to match the 1:1 image; the body (146 x 143 mm) fills ~92% of it, the rest is the image margin.
  width: 18,
  height: 18,
  image: '/devices/roborio.png',
  role: 'controller',
  canTermination: 'fixed',
  // Port x/y measured from public/devices/roborio.png (1 cell = 1024 / 18 px); conductor order from the sources above.
  ports: [
    { id: 'pos', label: 'V', kind: 'power_pos', x: 4.57, y: 2.3 },
    { id: 'neg', label: 'C', kind: 'power_neg', x: 4.57, y: 2.69 },
    { id: 'can_l', label: 'L (GRN)', kind: 'can_l', x: 1.62, y: 2.95 },
    { id: 'can_h', label: 'H (YEL)', kind: 'can_h', x: 1.62, y: 3.46 },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 11.37, y: 2.76 },
    { id: 'rsl_s', label: 'S', kind: 'signal', x: 3.25, y: 16.07 },
    { id: 'rsl_gnd', label: 'GND', kind: 'signal', x: 3.25, y: 16.35 },
  ],
  labels: [
    { text: 'CAN', x: 1.76, y: 2.4 },
    { text: 'INPUT', x: 4.36, y: 3.9 },
    { text: 'I2C', x: 3.2, y: 4.62 },
    { text: 'RS-232', x: 3.35, y: 5.94 },
    { text: 'DIO', x: 3.0, y: 10.9 },
    { text: 'SPI', x: 13.83, y: 4.1 },
    { text: 'POWER', x: 15.6, y: 2.69 },
    { text: 'STATUS', x: 15.6, y: 3.25 },
    { text: 'RADIO', x: 15.6, y: 4.08 },
    { text: 'COMM', x: 15.6, y: 4.62 },
    { text: 'MODE', x: 15.6, y: 5.19 },
    { text: 'RSL', x: 15.6, y: 6.01 },
    { text: 'PWM', x: 14.85, y: 10.8 },
    { text: 'MXP', x: 8.91, y: 11.34 },
    { text: 'RSL', x: 3.25, y: 15.3 },
    { text: 'RELAY', x: 7.11, y: 15.3 },
    { text: 'ANALOG IN', x: 10.74, y: 15.3 },
    { text: 'RESET', x: 13.97, y: 15.3 },
    { text: 'USER', x: 15.08, y: 15.3 },
  ],
}
