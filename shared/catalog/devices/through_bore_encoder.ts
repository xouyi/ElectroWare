// Sources:
// https://docs.revrobotics.com/rev-crossover-products/sensors/tbe/specs (V2: JST-PH 6-pin; 3.3-5 V input;
//   ABI-mode pinout +V, ABS, ENC A, ENC B, ENC I, GND; drawing 50.0 x 57.5 mm, connector on the side)
// https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html (roboRIO DIO: S, V, ground)
// https://www.revrobotics.com/rev-11-3174/ (top-view product photo; the image is an edit of it with the markings removed)
// Connector on the right side face, lower half (drawing side view), in pinout order. The pinout figure does not say which
// end of the connector +V is at relative to the housing; +V is drawn toward the bearing. Checked 2026-12-22: the
// application-examples wiring figures (https://docs.revrobotics.com/rev-crossover-products/sensors/tbe/application-examples)
// show the cable plug detached from the housing, so they do not settle it either. The real pins are 2 mm apart;
// they are spread here so they can be clicked. The supply normally comes from the roboRIO DIO header's own 5V/GND pins,
// which the catalog does not model: power is wired implicitly once a signal output reaches a DIO port.
import type { DeviceDef } from '../types'

export const throughBoreEncoder: DeviceDef = {
  id: 'through_bore_encoder',
  name: 'REV Through Bore Encoder',
  shortName: 'Through Bore',
  description: 'REV Through Bore Encoder: içinden mil geçen, dönüşü ve mutlak açıyı ölçen enkoder.',
  hint: "Üç kablo: ABS (ya da ENC A) ucunu roboRIO DIO başlığının S pinine, +V'yi aynı başlığın 5V pinine, GND'yi GND pinine bağla.",
  descriptionEn: 'REV Through Bore Encoder: a shaft goes through it; measures rotation and absolute angle.',
  hintEn: 'Three wires: ABS (or ENC A) to the S pin of a roboRIO DIO header, +V to the 5V pin of the same header, GND to GND.',
  category: 'sensor',
  width: 6, // 50.0 mm
  height: 7, // 57.5 mm
  image: '/devices/through_bore_encoder.webp',
  supply: [3.3, 5], // specs: 3.3-5 V input
  ports: [
    { id: 'pos', label: '+V', kind: 'power_pos', x: 4.6, y: 4.25 },
    { id: 'abs', label: 'ABS', kind: 'signal', x: 4.6, y: 4.65 },
    { id: 'enc_a', label: 'ENC A', kind: 'signal', x: 4.6, y: 5.05 },
    { id: 'enc_b', label: 'ENC B', kind: 'signal', x: 4.6, y: 5.45 },
    { id: 'enc_i', label: 'ENC I', kind: 'signal', x: 4.6, y: 5.85 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 4.6, y: 6.25 },
  ],
}
