// Sources:
// https://grapplerobotics.au/product/lasercan/ (4.5-8 V on batch 1, 4.5-16 V from batch 2; 40 mA; 25 x 25 x 7.5 mm)
// https://raw.githubusercontent.com/GrappleRobotics/LaserCAN/master/docs/getting-started.md (power and CAN pads; CAN
//   passes through the board; V+ may also come from a roboRIO 5 V or 6 V pin)
// https://raw.githubusercontent.com/GrappleRobotics/LaserCAN/master/docs/imgs/lasercan.png (pads: CANL, CANH, GND, V+
//   down one side; V+, GND, CANH, CANL down the other)
// https://raw.githubusercontent.com/GrappleRobotics/LaserCAN/master/LaserCAN-Major-Dimensions.pdf (25 x 25 mm)
// The second V+/GND pad pair, for feeding the next LaserCAN, is not modelled.
import type { DeviceDef } from '../types'

export const lasercan: DeviceDef = {
  id: 'lasercan',
  name: 'LaserCAN',
  description: 'Grapple Robotics LaserCAN: uçuş süresi (ToF) lazer mesafe sensörü; CAN üzerinden bildirir.',
  hint: "V+ ve GND pedlerini PD'de sigortalı bir kanala ya da roboRIO 5V pinine bağla. DİKKAT: ilk parti (Batch 1) en çok 8V alır, 12V'a bağlama. CAN bir çiftten girer, diğerinden çıkar.",
  descriptionEn: 'Grapple Robotics LaserCAN: time-of-flight laser distance sensor; reports over CAN.',
  hintEn: 'Feed the V+ and GND pads from a fused PD channel or a roboRIO 5V pin. CAUTION: batch 1 boards take 8V at most, never 12V. CAN enters on one pair, leaves on the other.',
  category: 'sensor',
  width: 4, // 25 mm, widened for the pads
  height: 4,
  image: '/devices/lasercan.webp',
  role: 'can_device',
  supply: [4.5, 16],
  headerPower: true,
  draw: 0.04, // 40 mA, grapplerobotics.au
  ports: [
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 0.3, y: 1.2 },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 0.3, y: 1.9 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 0.3, y: 2.6 },
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 0.3, y: 3.3 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 3.7, y: 1.9 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 3.7, y: 2.6 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
