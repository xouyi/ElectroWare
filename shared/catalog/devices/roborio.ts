// Sources:
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/pinouts.html (port locations, figure 18)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/dimensions.html (port coordinates in mm)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/can.html (L (GRN) above H (YEL); internal 120 ohm termination)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/rsl-port.html (S above GND)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/wiringpower.html (COMBICON V = positive, C = negative)
// https://www.ni.com/docs/en-US/bundle/roborio-20-specs/page/specs.html (14.6 cm x 14.3 cm)
// https://wiki.penfieldrobotics.com/wiki/images/d/d1/RoboRIO_User_Manual.pdf (copy of the NI roboRIO user manual:
//   figure 1 DIO 0 at the top to 9 at the bottom, header pins GND / 5V / S from the board edge inward; figure 8, table 7)
// Power, CAN, RSL, Ethernet, one USB host port and the DIO signal pins are modelled; the DIO 5V/GND pins and PWM/AI/relay/MXP are left out.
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
    // Upper USB-A host port (USB 2.0 host, used by the CANivore).
    { id: 'usb', label: 'USB', kind: 'signal', x: 9.11, y: 1.8 },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 11.37, y: 2.76 },
    { id: 'rsl_s', label: 'S', kind: 'signal', x: 3.25, y: 16.07 },
    { id: 'rsl_gnd', label: 'GND', kind: 'signal', x: 3.25, y: 16.35 },
    // DIO S pins: the innermost pin of each header.
    { id: 'dio0', label: '0', kind: 'signal', x: 1.96, y: 7.16 },
    { id: 'dio1', label: '1', kind: 'signal', x: 1.96, y: 8.02 },
    { id: 'dio2', label: '2', kind: 'signal', x: 1.96, y: 8.87 },
    { id: 'dio3', label: '3', kind: 'signal', x: 1.96, y: 9.72 },
    { id: 'dio4', label: '4', kind: 'signal', x: 1.96, y: 10.58 },
    { id: 'dio5', label: '5', kind: 'signal', x: 1.96, y: 11.44 },
    { id: 'dio6', label: '6', kind: 'signal', x: 1.96, y: 12.29 },
    { id: 'dio7', label: '7', kind: 'signal', x: 1.96, y: 13.14 },
    { id: 'dio8', label: '8', kind: 'signal', x: 1.96, y: 14.0 },
    { id: 'dio9', label: '9', kind: 'signal', x: 1.96, y: 14.86 },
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
