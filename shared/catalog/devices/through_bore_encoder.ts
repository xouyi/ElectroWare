// Sources:
// https://docs.revrobotics.com/rev-crossover-products/sensors/tbe/specs (V2: JST-PH 6-pin; 3.3-5 V input;
//   ABI-mode pinout +V, ABS, ENC A, ENC B, ENC I, GND; drawing 50.0 x 57.5 mm, connector on the side)
// https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html (roboRIO DIO: S, V, ground)
// Connector on the right edge in pinout order. The supply normally comes from the roboRIO DIO header's own 5V/GND pins,
// which the catalog does not model: power is wired implicitly once a signal output reaches a DIO port.
import type { DeviceDef } from '../types'

export const throughBoreEncoder: DeviceDef = {
  id: 'through_bore_encoder',
  name: 'REV Through Bore Encoder',
  category: 'sensor',
  width: 6, // 50.0 mm
  height: 7, // 57.5 mm
  supply: [3.3, 5], // specs: 3.3-5 V input
  ports: [
    { id: 'pos', label: '+V', kind: 'power_pos', x: 6, y: 2 },
    { id: 'abs', label: 'ABS', kind: 'signal', x: 6, y: 2.5 },
    { id: 'enc_a', label: 'ENC A', kind: 'signal', x: 6, y: 3 },
    { id: 'enc_b', label: 'ENC B', kind: 'signal', x: 6, y: 3.5 },
    { id: 'enc_i', label: 'ENC I', kind: 'signal', x: 6, y: 4 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 6, y: 4.5 },
  ],
}
