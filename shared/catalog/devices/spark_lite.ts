// Sources (checked 2026-12-28; REV's documentation site has no SPARK Lite page yet):
// https://www.revrobotics.com/rev-11-3350/ (68.1 x 38.1 mm; 6.5-21 V, 40 A continuous; 12 AWG power and motor wires; 4-pin JST-PH
//   with the CAN cable REV-11-1880 in the box; drives NEO, NEO 550, NEO Vortex and 12 V brushed motors; product photo: A red, B black,
//   C white; V+ red, V- black)
// https://www.revrobotics.com/content/docs/REV-11-3350-DR.PDF (top view: wire and connector positions)
// https://docs.revrobotics.com/brushless/spark-max/specs/control-connections (CAN pinout of the 4-pin port the same cable plugs into
//   on a SPARK MAX: 1 and 3 CAN High, 2 and 4 CAN Low; not published separately for the SPARK Lite)
// https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2 (legal for 2027)
// Drawn turned a quarter clockwise from REV's top view: power end left (V+ above V-), motor end right (A, B, C). The CAN/PWM port
// sits above the power wires; its pins are spread along the edge so each can be clicked. The 6-pin encoder port is not modelled,
// as on the SPARK MAX.
import type { DeviceDef } from '../types'

export const sparkLite: DeviceDef = {
  id: 'spark_lite',
  name: 'SPARK Lite',
  description: 'REV SPARK Lite: NEO, NEO 550 ve fırçalı motorları süren küçük motor sürücüsü (sürekli 40A). 2027 sezonu için onaylandı.',
  hint: "V+ ve V− uçlarını PD'de kendi sigortalı kanalına bağla. Fırçasız motorun A, B, C fazlarını aynı harfli uçlara bağla. CAN bir çiftten girer, diğerinden çıkar.",
  descriptionEn: 'REV SPARK Lite: small motor controller for NEO, NEO 550 and brushed motors (40 A continuous). Approved for the 2027 season.',
  hintEn: 'Give V+ and V− their own fused PD channel. Connect brushless motor phases A, B, C to the same letters. CAN comes in on one pair and leaves on the other.',
  category: 'control',
  width: 9, // 68.1 mm
  height: 5, // 38.1 mm
  image: '/devices/spark_lite.webp',
  role: 'motor_controller',
  legalFrom: 2027,
  supply: [6.5, 21],
  brushedOutputs: ['a', 'b'], // product photo: A red, B black
  ports: [
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 0.6, y: 2.35, awg: [12, 12] },
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 0.6, y: 3.5, awg: [12, 12] },
    { id: 'can_l_2', label: '4 CANL', kind: 'can_l', x: 0, y: 1.3 },
    { id: 'can_h_2', label: '3 CANH', kind: 'can_h', x: 0, y: 1.8 },
    { id: 'can_l_1', label: '2 CANL', kind: 'can_l', x: 0, y: 4.05 },
    { id: 'can_h_1', label: '1 CANH', kind: 'can_h', x: 0, y: 4.55 },
    { id: 'a', label: 'A', kind: 'motor_phase', x: 8.4, y: 1, awg: [12, 12] },
    { id: 'b', label: 'B', kind: 'motor_phase', x: 8.4, y: 2, awg: [12, 12] },
    { id: 'c', label: 'C', kind: 'motor_phase', x: 8.4, y: 3, awg: [12, 12] },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
