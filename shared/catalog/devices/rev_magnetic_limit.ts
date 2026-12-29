// Sources:
// https://docs.revrobotics.com/rev-crossover-products/sensors/magnetic-limit-switch/specs (3.3-5.0 V; digital,
//   active low, normally open, omnipolar; the signal can be taken from the n or the n+1 wire)
// https://revrobotics.com/content/docs/REV-31-1462-DR.pdf (drawing: 41.5 x 15.0 x 17.0 mm, 4-pin JST PH on one end)
// https://docs.revrobotics.com/duo-control/sensors/digital (JST PH sensor cable: black ground, red power, blue n,
//   white n+1)
// Not settled: REV publishes no roboRIO wiring figure for it and no current draw.
import type { DeviceDef } from '../types'

export const revMagneticLimit: DeviceDef = {
  id: 'rev_magnetic_limit',
  name: 'REV Magnetic Limit Switch',
  description: 'REV Magnetic Limit Switch (REV-31-1462): mıknatıs yaklaşınca sinyali GND’ye çeken Hall etkili limit anahtarı.',
  hint: "JST PH kablosu: kırmızıyı Systemcore Smart I/O portunun + pinine (3,3V), siyahı - pinine, sinyali (beyaz ya da mavi) S pinine bağla. Mıknatıs gelince değer false okunur.",
  descriptionEn: 'REV Magnetic Limit Switch (REV-31-1462): a Hall-effect limit switch that pulls its signal to ground near a magnet.',
  hintEn: 'JST PH cable: red to the + pin (3.3 V) of a Systemcore Smart I/O port, black to -, the signal (white or blue) to S. It reads false when the magnet is there.',
  shortName: 'Mag Limit',
  category: 'sensor',
  width: 6, // 41.5 mm, widened for the pins
  height: 3, // 15.0 mm
  image: '/devices/rev_magnetic_limit.webp',
  supply: [3.3, 5],
  ports: [
    { id: 'pos', label: '+V', kind: 'power_pos', x: 5.7, y: 0.8 },
    { id: 'out', label: 'SIG', kind: 'signal', x: 5.7, y: 1.5 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 5.7, y: 2.2 },
  ],
}
