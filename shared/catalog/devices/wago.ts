// Sources:
// https://www.wago.com/global/221-413 (221-413 lever splicing connector, 3-conductor, 24-12 AWG, 18.8 x 18.6 mm footprint)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html (Wago 221 inline splicing in the kitbot)
// All three clamps are one conductor; it carries whatever is spliced into it, so ports use the any kind.
import type { DeviceDef } from '../types'

export const wago: DeviceDef = {
  id: 'wago',
  name: 'WAGO 221-413 Splicing Connector',
  description: 'WAGO 221-413: kabloları vidasız birleştiren üç girişli, kollu ek klemensi.',
  hint: "Birleştirmek istediğin kabloları girişlerine tak; içeride hepsi birbirine bağlıdır. PDH'de terminal başına tek kablo kuralı için bununla ek yap.",
  shortName: 'WAGO',
  category: 'power',
  width: 2, // 18.8 mm
  height: 2, // 18.6 mm
  role: 'junction',
  ports: [
    { id: 'p1', label: '1', kind: 'any', x: 0.5, y: 2, awg: [12, 24] },
    { id: 'p2', label: '2', kind: 'any', x: 1, y: 2, awg: [12, 24] },
    { id: 'p3', label: '3', kind: 'any', x: 1.5, y: 2, awg: [12, 24] },
  ],
  internal: [['p1', 'p2', 'p3']],
}
