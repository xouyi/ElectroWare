// Sources:
// https://store.ctr-electronics.com/content/user-manual/Pigeon2%20User's%20Guide.pdf (offline; archived copy:
//   https://web.archive.org/web/20221117171222/https://store.ctr-electronics.com/content/user-manual/Pigeon2%20User's%20Guide.pdf)
//   (1.77 x 1.77 in; one 22 AWG power pair red Vdd / black ground; two 22 AWG CAN pairs, the two yellow
//   (CANH) and the two green (CANL) wires are electrically common)
// Section 8 drawing: the leads leave one edge through two round bosses (drawn here on the bottom edge, drawing rotated
// 180 degrees). Which pair leaves through which boss is not specified, so the six pins are spaced evenly across both.
//   (02/13/2023 rev., section 1.3: supply voltage 6.0-28.0 V)
import type { DeviceDef } from '../types'

export const pigeon2: DeviceDef = {
  id: 'pigeon2',
  name: 'Pigeon 2.0',
  description: 'CTRE Pigeon 2.0: robotun yönünü ve dönüşünü ölçen jiroskop (IMU); CAN üzerinden bildirir.',
  hint: 'Gücü 6–28V veren bir çıkıştan (PD kanalı ya da VRM 12V) al. CAN zinciri bir CANH/CANL çiftinden girer, diğerinden çıkar.',
  descriptionEn: 'CTRE Pigeon 2.0: the gyro (IMU) that measures the robot\'s heading and rotation and reports over CAN.',
  hintEn: 'Power it from a 6–28V output (PD channel or VRM 12V). The CAN chain comes in on one CANH/CANL pair and leaves on the other.',
  category: 'sensor',
  width: 6, // 45 mm
  height: 6,
  image: '/devices/pigeon2.webp',
  role: 'can_device',
  supply: [6, 28],
  // Port x/y measured from public/devices/pigeon2.webp.
  ports: [
    { id: 'pos', label: 'Vdd', kind: 'power_pos', x: 1.575, y: 5.65, awg: [22, 22] },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 2.125, y: 5.65, awg: [22, 22] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 2.675, y: 5.65, awg: [22, 22] },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 3.225, y: 5.65, awg: [22, 22] },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 3.775, y: 5.65, awg: [22, 22] },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 4.325, y: 5.65, awg: [22, 22] },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
