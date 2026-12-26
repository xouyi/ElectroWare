// Sources:
// https://ctre.download/files/user-manual/CANdle%20User's%20Guide.pdf (Rev 1.0: +VIN 6-28 V, outputs 6 A at most;
//   leads: red/black 18 AWG supply, two yellow CANH and two green CANL 22 AWG, 5VOUT, white DOUT, gray -VOUT 18 AWG;
//   5 V strips take 5VOUT, DOUT, -VOUT; 2.7 x 1 in)
// The +VOUT lead for 12 V strips is not modelled.
import type { DeviceDef } from '../types'

export const candle: DeviceDef = {
  id: 'candle',
  name: 'CANdle',
  description: 'CTRE CANdle: CAN ile yönetilen LED sürücüsü; 8 dahili LED ve harici şerit için 5V çıkış verir.',
  hint: "VIN+/VIN−'yi PD'de sigortalı bir kanala bağla. CAN bir çiftten girer, diğerinden çıkar. Şeridi 5VOUT, DOUT ve −VOUT'a bağla; şeride VIN tellerini bağlama.",
  descriptionEn: 'CTRE CANdle: CAN LED controller with 8 LEDs of its own and a 5V output for an external strip.',
  hintEn: 'Feed VIN+/VIN- from a fused PD channel. CAN enters on one pair and leaves on the other. Wire the strip to 5VOUT, DOUT and -VOUT, never to VIN.',
  category: 'control',
  width: 9, // 68.6 mm
  height: 4, // 25.4 mm, widened for the pins
  image: '/devices/candle.webp',
  role: 'can_device',
  supply: [6, 28],
  // 6 A at most (User's Guide, section 1.4).
  outputs: [{ group: 'out_5v', volts: 5, maxAmps: 6 }],
  ports: [
    { id: 'pos', label: 'VIN+', kind: 'power_pos', x: 0.4, y: 1.2, awg: [18, 18] },
    { id: 'neg', label: 'VIN-', kind: 'power_neg', x: 0.4, y: 2.1, awg: [18, 18] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 2.4, y: 3.7, awg: [22, 22] },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 3.8, y: 3.7, awg: [22, 22] },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 5.2, y: 3.7, awg: [22, 22] },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 6.6, y: 3.7, awg: [22, 22] },
    { id: 'out_5v_pos', label: '5VOUT', kind: 'power_pos', x: 8.6, y: 1, group: 'out_5v', awg: [18, 18] },
    { id: 'dout', label: 'DOUT', kind: 'signal', x: 8.6, y: 2, awg: [18, 18] },
    { id: 'out_5v_neg', label: '-VOUT', kind: 'power_neg', x: 8.6, y: 3, group: 'out_5v', awg: [18, 18] },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
