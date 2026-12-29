// Sources:
// https://revrobotics.eu/content/docs/REV-31-1557-DS.pdf (3.3 V at most; I2C, address 0x52; drawing)
// https://www.revrobotics.com/rev-31-1557/ (41.7 x 17 x 15 mm; 4-pin JST PH; the roboRIO needs an I2C adapter cable)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/pinouts.html (roboRIO I2C: GND, 3.3V, SCL, SDA)
// Not settled: REV publishes no current draw. The pins are named by signal, not by cable colour.
import type { DeviceDef } from '../types'

export const revColorV3: DeviceDef = {
  id: 'rev_color_v3',
  name: 'REV Color Sensor V3',
  description: 'REV Color Sensor V3: rengi ve yakındaki cismin uzaklığını ölçer; I2C ile okunur.',
  hint: "3.3V, GND, SCL ve SDA'yı kontrolcünün I2C portunda aynı adlı pinlere bağla (REV I2C adaptör kablosu). 5V verme: sensör bozulur.",
  descriptionEn: 'REV Color Sensor V3: measures colour and the distance of a near object; read over I2C.',
  hintEn: 'Connect 3.3V, GND, SCL and SDA to the pins of the same name on the controller I2C port (REV I2C adapter cable). Never give it 5V.',
  shortName: 'Color V3',
  category: 'sensor',
  width: 6, // 41.7 mm, widened for the pins
  height: 3, // 17 mm
  image: '/devices/rev_color_v3.webp',
  supply: [3.3, 3.3],
  ports: [
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 5.7, y: 0.45 },
    { id: 'pos', label: '3.3V', kind: 'power_pos', x: 5.7, y: 1.15 },
    { id: 'scl', label: 'SCL', kind: 'signal', x: 5.7, y: 1.85 },
    { id: 'sda', label: 'SDA', kind: 'signal', x: 5.7, y: 2.55 },
  ],
}
