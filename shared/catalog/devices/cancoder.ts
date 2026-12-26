// Sources:
// https://store.ctr-electronics.com/content/user-manual/CANCoder%20User's%20Guide.pdf
//   (section 2.2: six through-holes in four columns GND, CANL x2, CANH x2, 12V, two CAN pigtails; section 5 bottom view:
//   housing 21.7 x 26.9 mm; archived copy:
//   https://web.archive.org/web/20221119214639/https://store.ctr-electronics.com/content/user-manual/CANCoder%20User's%20Guide.pdf)
//   (02/13/2023 rev., section 1.3: supply voltage 6.0-16.0 V)
// https://v6.docs.ctr-electronics.com/en/stable/docs/hardware-reference/cancoder/index.html (CANH yellow, CANL green)
// Wires leave the bottom edge in the board's hole order; the pins sit along the housing's bottom edge, spread wider than the
// 2.54 mm hole pitch so they can be clicked. The image follows the section 5 outline and the section 2.2 housing photo.
import type { DeviceDef } from '../types'

export const cancoder: DeviceDef = {
  id: 'cancoder',
  name: 'CANcoder',
  description: 'CTRE CANcoder: mutlak manyetik açı sensörü; swerve modülünün yönünü ölçüp CAN üzerinden bildirir.',
  hint: '12V ve GND uçlarını 6–16V veren bir çıkışa (PD kanalı ya da VRM 12V) bağla. CAN zinciri bir CANH/CANL çiftinden girer, diğerinden çıkar.',
  descriptionEn: 'CTRE CANcoder: absolute magnetic angle sensor; measures a swerve module\'s heading and reports it over CAN.',
  hintEn: 'Connect 12V and GND to a 6–16V output (PD channel or VRM 12V). The CAN chain comes in on one CANH/CANL pair and leaves on the other.',
  category: 'sensor',
  width: 4, // 21.7 mm housing, widened for the six pins
  height: 3, // 26.9 mm
  image: '/devices/cancoder.webp',
  role: 'can_device',
  supply: [6, 16],
  // Port x/y measured from public/devices/cancoder.webp.
  ports: [
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 1.0, y: 2.88 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 1.4, y: 2.88 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 1.8, y: 2.88 },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 2.2, y: 2.88 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 2.6, y: 2.88 },
    { id: 'pos', label: '12V', kind: 'power_pos', x: 3.0, y: 2.88 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
