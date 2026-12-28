// Sources (checked 2026-12-28):
// https://andymark.com/products/koors40-brushed-dc-motor-controller (am-5600_CAN: brushed motors only, 40 A continuous, 6-18 V, CAN and
//   PWM; product photo: V+ red and V- black on one end with the yellow/green CAN pair between them, M+ and M- on the other end)
// https://docs.andymark.com/frc-electronics/koors40-brushed-speed-controller/can-+-pwm-am-5600_can/examples (one twisted pair, yellow and
//   green, "matches the colors of the CAN bus"; CAN ID 0 from the factory)
// https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2 (legal for 2027)
// Top view with the printed name upright: motor end left (M- above M+), power end right (V- above V+). AndyMark publishes neither the
// size, the wire gauge nor a terminator, so the footprint takes the photo's proportions and no gauge or termination is stated.
import type { DeviceDef } from '../types'

export const koors40Can: DeviceDef = {
  id: 'koors40_can',
  name: 'AndyMark Koors40 CAN',
  shortName: 'Koors40 CAN',
  description: 'AndyMark Koors40 CAN: CIM gibi fırçalı motorları CAN üzerinden süren motor sürücüsü (sürekli 40A). 2027 sezonu için onaylandı.',
  hint: "V+ ve V− uçlarını PD'de kendi sigortalı kanalına, M+ ve M− uçlarını fırçalı motora bağla. Tek CAN çifti var (sarı H, yeşil L): zincire WAGO ile ekle.",
  descriptionEn: 'AndyMark Koors40 CAN: CAN motor controller for brushed motors such as the CIM (40 A continuous). Approved for the 2027 season.',
  hintEn: 'Give V+ and V− their own fused PD channel and wire M+ and M− to a brushed motor. It has one CAN pair (yellow H, green L): splice it into the chain with WAGOs.',
  category: 'control',
  width: 10,
  height: 5,
  image: '/devices/koors40_can.webp',
  role: 'motor_controller',
  brushed: true,
  legalFrom: 2027,
  supply: [6, 18],
  ports: [
    { id: 'm_neg', label: 'M-', kind: 'motor_phase', x: 0.2, y: 1.05 },
    { id: 'm_pos', label: 'M+', kind: 'motor_phase', x: 0.2, y: 3.95 },
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 9.8, y: 0.95 },
    { id: 'can_h', label: 'CANH', kind: 'can_h', x: 9.8, y: 1.53 },
    { id: 'can_l', label: 'CANL', kind: 'can_l', x: 9.8, y: 2.03 },
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 9.8, y: 4.05 },
  ],
}
