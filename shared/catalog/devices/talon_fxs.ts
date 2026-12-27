// Sources:
// https://ctre.download/files/user-manual/Talon%20FXS%20User's%20Guide.pdf (Rev 1.1: 6-24 V operating, 60 A continuous;
//   ring terminals V+, V-, CAN H, CAN L, stator A, B, C, torque 0.9 Nm (CAN 0.6 Nm); 6-pin JST port for brushless motor
//   sensors; 1.43 x 1.16 x 3.06 in; section 2.2 wiring figure)
// Top view of the section 2.2 figure turned a quarter clockwise: CAN at the left end, then V- above V+, the stator
// terminals A, B, C from the top and the JST port at the right. There is one ring terminal per CAN line, so the incoming
// and outgoing lugs stack on it. The 10-pin data port is not modelled. No breaker value is published.
import type { DeviceDef } from '../types'

export const talonFxs: DeviceDef = {
  id: 'talon_fxs',
  name: 'Talon FXS',
  description: 'CTRE Talon FXS: Minion gibi fırçasız motorları (ve fırçalı motorları) süren CAN motor sürücüsü.',
  hint: "V+/V−'yi PD'de kendi sigortalı kanalına bağla. Motorun kırmızı, siyah, beyaz fazlarını A, B, C'ye, sensör kablosunu JST'ye tak. CAN'de giren ve çıkan pabuç üst üste.",
  descriptionEn: 'CTRE Talon FXS: CAN motor controller for brushless motors such as the Minion (and brushed motors).',
  hintEn: 'Give V+/V- their own fused PD channel. Red, black, white phases go to A, B, C; the sensor cable to JST. Stack the incoming and outgoing CAN lugs.',
  category: 'control',
  width: 10, // 77.7 mm
  height: 5, // 36.3 mm
  image: '/devices/talon_fxs.webp',
  role: 'motor_controller',
  supply: [6, 24],
  // Any pair: https://api.ctr-electronics.com/phoenix6/latest/csharp/api/CTRE.Phoenix6.Signals.BrushedMotorWiringValue.html
  brushedOutputs: ['a', 'b', 'c'],
  ports: [
    { id: 'can_h', label: 'H', kind: 'can_h', stud: true, x: 0.4, y: 1.9, maxWires: 2 },
    { id: 'can_l', label: 'L', kind: 'can_l', stud: true, x: 0.4, y: 3.1, maxWires: 2 },
    { id: 'neg', label: 'V-', kind: 'power_neg', stud: true, x: 2, y: 1.2 },
    { id: 'pos', label: 'V+', kind: 'power_pos', stud: true, x: 2, y: 3.8 },
    { id: 'a', label: 'A', kind: 'motor_phase', stud: true, x: 7, y: 1.2, awg: [12, 12] },
    { id: 'b', label: 'B', kind: 'motor_phase', stud: true, x: 7, y: 2.5, awg: [12, 12] },
    { id: 'c', label: 'C', kind: 'motor_phase', stud: true, x: 7, y: 3.8, awg: [12, 12] },
    { id: 'jst', label: 'JST', kind: 'signal', x: 9.5, y: 2.5 },
  ],
}
