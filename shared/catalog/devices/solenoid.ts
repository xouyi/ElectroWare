// Sources:
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-pneumatics-pcm.html (a single-acting valve takes one
//   numbered terminal pair, a double-acting one two; follow the lead colours or the datasheet for polarity)
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-pneumatics-ph.html
// 2026 FRC Game Manual R505 Table 8-2 (valves on a PCM/PH: one per channel), R804 (1/8 in NPT ports at most)
// Generic valves: teams use several makes (SMC, Festo, ...), so the body is schematic and the coil voltage is a field of the part.
import type { DeviceDef } from '../types'

export const solenoidSingle: DeviceDef = {
  id: 'solenoid_single',
  name: 'Single Solenoid Valve',
  shortName: 'Valve 1x',
  description: 'Tek bobinli (yay dönüşlü) pnömatik valf: bobin enerjiliyken pistonu bir yöne sürer, enerji kesilince geri döner. 12V ya da 24V.',
  hint: "Bobinin + ve − uçlarını PCM ya da PH'de aynı numaralı kanala bağla. Bobin gerilimi modülün ayarıyla aynı olmalı.",
  descriptionEn: 'Single-coil (spring return) pneumatic valve: drives the cylinder one way while powered and returns when power is cut. 12V or 24V.',
  hintEn: 'Wire the + and − leads of the coil to one numbered channel of the PCM or PH. The coil voltage must match the module setting.',
  category: 'control',
  width: 9,
  height: 4,
  image: '/devices/solenoid_single.webp',
  role: 'solenoid',
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 0.6, y: 1.4 },
    { id: 'neg', label: '-', kind: 'power_neg', x: 0.6, y: 2.6 },
  ],
}

export const solenoidDouble: DeviceDef = {
  id: 'solenoid_double',
  name: 'Double Solenoid Valve',
  shortName: 'Valve 2x',
  description: 'Çift bobinli pnömatik valf: A bobini pistonu bir yöne, B bobini diğer yöne sürer; enerji kesilince son konumunda kalır. 12V ya da 24V.',
  hint: "A ve B bobinlerinin her birini PCM ya da PH'de ayrı bir numaralı kanala bağla (iki kanal kullanır). Bobin gerilimi modülün ayarıyla aynı olmalı.",
  descriptionEn: 'Double-coil pneumatic valve: coil A drives the cylinder one way, coil B the other; it holds its last position without power. 12V or 24V.',
  hintEn: 'Wire coils A and B each to its own numbered channel of the PCM or PH (two channels in all). The coil voltage must match the module setting.',
  category: 'control',
  width: 12,
  height: 4,
  image: '/devices/solenoid_double.webp',
  role: 'solenoid',
  ports: [
    { id: 'a_pos', label: 'A+', kind: 'power_pos', x: 0.6, y: 1.4, group: 'a' },
    { id: 'a_neg', label: 'A-', kind: 'power_neg', x: 0.6, y: 2.6, group: 'a' },
    { id: 'b_pos', label: 'B+', kind: 'power_pos', x: 11.4, y: 1.4, group: 'b' },
    { id: 'b_neg', label: 'B-', kind: 'power_neg', x: 11.4, y: 2.6, group: 'b' },
  ],
}
