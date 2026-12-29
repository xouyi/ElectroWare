// Sources:
// https://andymark.com/products/navx3-can-robotics-navigation-sensor (CAN FD with CAN 2.0 fallback, WAGO lever terminals, reverse
//   power protection, USB-C; product photo: H, L, H, L, +, - from top to bottom, "30V MAX")
// https://learn.studica.com/docs/frc/navx3/wiring/ (8-30 V on the WAGO power terminals, or 5 V over USB; the product pages say
//   5-30 V, the narrower range is used here)
// https://learn.studica.com/docs/frc/navx3/code/ (each navX3 on a bus needs its own CAN ID)
// Assumed, because Studica publishes nothing on it: no built-in 120 ohm (add a terminator when it ends the chain); 24-14 AWG, the
// range of WAGO 2601 lever terminals, which the 3.5 mm pitch in the photo matches; about 40 x 45 mm, scaled from the photo by its
// USB-C socket. The two H and the two L terminals are taken as joined inside, like the pairs of other daisy-chained parts.
// Not modelled: the USB-C port (direct connection or backup supply).
import type { DeviceDef } from '../types'

export const navx3: DeviceDef = {
  id: 'navx3',
  name: 'navX3-CAN',
  description: 'Studica navX3-CAN: robotun yönünü ve dönüşünü ölçen jiroskop (IMU); CAN üzerinden bildirir.',
  hint: "Gücü 8–30V veren bir çıkıştan (PD kanalı ya da VRM 12V) al. CAN zinciri bir H/L çiftinden girer, diğerinden çıkar. Zincirin sonundaysa 120 Ω sonlandırıcı ekle. Kendine ait bir CAN ID ver.",
  descriptionEn: 'Studica navX3-CAN: a gyro (IMU) that measures the robot\'s heading and rotation and reports over CAN.',
  hintEn: 'Power it from an 8–30V output (PD channel or VRM 12V). The CAN chain comes in on one H/L pair and leaves on the other. Add a 120 Ω terminator if it ends the chain. Give it its own CAN ID.',
  shortName: 'navX3',
  category: 'sensor',
  width: 5, // 40 mm
  height: 6, // 45 mm and a margin
  image: '/devices/navx3.webp',
  role: 'can_device',
  supply: [8, 30],
  ports: [
    { id: 'can_h_1', label: 'H', kind: 'can_h', x: 0.35, y: 0.69, awg: [14, 24] },
    { id: 'can_l_1', label: 'L', kind: 'can_l', x: 0.35, y: 1.13, awg: [14, 24] },
    { id: 'can_h_2', label: 'H', kind: 'can_h', x: 0.35, y: 1.57, awg: [14, 24] },
    { id: 'can_l_2', label: 'L', kind: 'can_l', x: 0.35, y: 2.01, awg: [14, 24] },
    { id: 'pos', label: '+', kind: 'power_pos', x: 0.35, y: 3.81, awg: [14, 24] },
    { id: 'neg', label: '-', kind: 'power_neg', x: 0.35, y: 4.25, awg: [14, 24] },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
