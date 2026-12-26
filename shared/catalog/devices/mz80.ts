// Sources:
// https://www.mantech.co.za/Datasheets/Products/MD0052-E18-D80NK.pdf (E18-D80NK instruction guide: 5 V DC, 10-15 mA,
//   100 mA output, NPN three-wire, normally open, 18 mm diameter x 45 mm, 3-80 cm; its unit has red/black/blue wires)
// https://www.direnc.net/mz80-kizilotesi-sensor (sold as "MZ80": E18-D80NK, 5 V, NPN, brown or red = 5 V,
//   blue or green = GND, black or yellow = output; the page says normally closed)
// https://robotistan.com/mz80-infrared-sensor (MZ80: 5 V, 25-100 mA, 17 x 45 mm)
// https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html (DIO has a built-in pull-up)
// Not settled: wire colours differ between makers, and the sources disagree on normally open / normally closed and on
// current draw. The pins are named by function, and the hint asks to check the colours on the unit.
import type { DeviceDef } from '../types'

export const mz80: DeviceDef = {
  id: 'mz80',
  name: 'MZ80 Infrared Proximity Sensor',
  description: 'MZ80 (E18-D80NK) kızılötesi mesafe sensörü: önünde cisim olup olmadığını dijital olarak bildirir (3–80 cm, arkadaki vidayla ayarlanır).',
  hint: "Üç kablo: +5V'u (çoğunlukla kahverengi) DIO başlığının 5V pinine, GND'yi (mavi) GND pinine, çıkışı (siyah) S pinine bağla. Renkler üreticiye göre değişir; kendi sensöründen kontrol et.",
  descriptionEn: 'MZ80 (E18-D80NK) infrared proximity sensor: reports digitally whether something is in front of it (3-80 cm, set by the screw on the back).',
  hintEn: 'Three wires: +5V (usually brown) to the 5V pin of a DIO header, GND (blue) to GND, output (black) to S. Colours differ between makers; check yours.',
  shortName: 'MZ80',
  category: 'sensor',
  width: 6, // 45 mm
  height: 3, // 18 mm diameter, widened for the pins
  image: '/devices/mz80.webp',
  supply: [5, 5],
  ports: [
    { id: 'pos', label: '+5V', kind: 'power_pos', x: 5.7, y: 0.8 },
    { id: 'out', label: 'OUT', kind: 'signal', x: 5.7, y: 1.5 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 5.7, y: 2.2 },
  ],
}
