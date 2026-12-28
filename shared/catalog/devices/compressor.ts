// Sources:
// https://cdn.shopify.com/s/files/1/1223/4792/files/00090_92_95_2495_Manual.pdf (VIAIR 90C, part 00090: 12 V, 10 A at most,
//   5.9 x 2.1 x 4.5 in)
// https://viaircorp.com/products/90c-compressor
// 2026 FRC Game Manual R806 (one compressor on the robot, 1.1 cfm at 12 V at most)
// The manual gives neither the gauge nor the colours of its two leads; the pins are drawn where the leads leave the motor.
import type { DeviceDef } from '../types'

export const compressor: DeviceDef = {
  id: 'compressor',
  name: 'VIAIR 90C Compressor',
  shortName: 'Compressor',
  description: 'VIAIR 90C 12V hava kompresörü: tankları doldurur, en çok 10A çeker. Robotta yalnız bir kompresör olabilir.',
  hint: "+ ve − uçlarını PCM ya da PH'nin kompresör çıkışına en az 18 AWG kabloyla bağla; PD kanalına ya da motor sürücüsüne bağlama. Aynı modülde basınç şalteri de olmalı.",
  descriptionEn: 'VIAIR 90C 12V air compressor: fills the tanks and draws 10 A at most. A robot may carry only one.',
  hintEn: 'Wire + and − to the compressor output of the PCM or PH with 18 AWG or thicker, never to a PD channel or a motor controller. The same module needs a pressure switch.',
  category: 'motor',
  width: 19, // 149.9 mm
  height: 14, // 114.3 mm
  image: '/devices/compressor.webp',
  role: 'compressor',
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 0.9, y: 5 },
    { id: 'neg', label: '-', kind: 'power_neg', x: 0.9, y: 6.2 },
  ],
}
