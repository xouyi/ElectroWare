// Sources:
// https://docs.revrobotics.com/brushless/spark-flex/spark-flex-feature-description/power-and-motor-connections
//   (+ red / - black 12 AWG power wires; docks directly onto the NEO Vortex, no motor wires)
// https://docs.revrobotics.com/brushless/spark-flex/spark-flex-feature-description/control-connections
//   (two 1x3 CAN/PWM connectors, yellow CANH, green CANL; matching wires connected internally)
// https://docs.revrobotics.com/brushless/neo/vortex ("docking connections for motor phases and sensor")
// https://docs.revrobotics.com/brushless/spark-flex/overview/dock (brushed motors only through the SPARK Flex Dock, which
//   is not modelled: no brushedOutputs)
// https://docs.revrobotics.com/brushless/spark-flex/specs (28.2 mm body, 60 mm footprint, 12 AWG power, 26 AWG control)
// https://www.revrobotics.com/rev-11-2159/ (product photos; the image is an edit of the "Top-Inside" photo, wire stubs removed)
// Docking-face view: the three gold phase contacts on the right, the sensor connector at the bottom, the wire grommet on
// the left edge. The hero photo shows black (-) above the CAN leads above red (+) at the grommet; the leads are spread
// along the left edge so they can be clicked. A/B/C stand for the docking contacts, top to bottom, which carry the
// phases but are not lettered by REV.
import type { DeviceDef } from '../types'

export const sparkFlex: DeviceDef = {
  id: 'spark_flex',
  name: 'SPARK Flex',
  description: "REV SPARK Flex: NEO Vortex'in arkasına takılan ya da ayrı kullanılan fırçasız motor sürücüsü.",
  hint: "V+ ve V− uçlarını PD'de kendi sigortalı kanalına bağla. Motorun A, B, C fazlarını aynı harfli uçlara bağla. CAN bir çiftten girer, diğerinden çıkar.",
  descriptionEn: 'REV SPARK Flex: brushless motor controller that docks onto a NEO Vortex or is used on its own.',
  hintEn: 'Give V+ and V− their own fused PD channel. Connect motor phases A, B, C to the same letters. CAN comes in on one pair and leaves on the other.',
  category: 'control',
  width: 8, // 60 mm footprint plus the wire grommet, docking face
  height: 7, // 50.8 mm narrow side
  image: '/devices/spark_flex.webp',
  role: 'motor_controller',
  // Port x/y measured from public/devices/spark_flex.webp.
  ports: [
    { id: 'a', label: 'A', kind: 'motor_phase', x: 6.38, y: 2.19 },
    { id: 'b', label: 'B', kind: 'motor_phase', x: 6.79, y: 3.44 },
    { id: 'c', label: 'C', kind: 'motor_phase', x: 6.38, y: 4.69 },
    { id: 'pos', label: '+', kind: 'power_pos', x: 0.6, y: 4.2, awg: [12, 12] },
    { id: 'neg', label: '-', kind: 'power_neg', x: 0.6, y: 2.2, awg: [12, 12] },
    { id: 'can_h_1', label: 'CANH', kind: 'can_h', x: 0.6, y: 2.6 },
    { id: 'can_l_1', label: 'CANL', kind: 'can_l', x: 0.6, y: 3.0 },
    { id: 'can_h_2', label: 'CANH', kind: 'can_h', x: 0.6, y: 3.4 },
    { id: 'can_l_2', label: 'CANL', kind: 'can_l', x: 0.6, y: 3.8 },
  ],
  internal: [
    ['can_h_1', 'can_h_2'],
    ['can_l_1', 'can_l_2'],
  ],
}
