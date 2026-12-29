// Sources:
// https://learn.adafruit.com/ir-breakbeam-sensors.md (receiver: red, black, white or yellow; emitter: red, black;
//   3.3 V or 5 V; open collector output that needs a pull-up)
// https://www.adafruit.com/product/2167 and https://www.adafruit.com/product/2168 (3 mm and 5 mm pairs: 3.3-5.5 V,
//   emitter 10-20 mA, each half 20 x 10 x 8 mm)
// https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html (DIO has a built-in pull-up)
// One part for the pair: the receiver's three leads on the left half, the emitter's two on the right. The two halves are
// drawn facing each other; on the robot the gap between them is whatever the mechanism needs.
import type { DeviceDef } from '../types'

export const irBreakBeam: DeviceDef = {
  id: 'ir_break_beam',
  name: 'IR Break Beam Sensor',
  description: 'IR ışın sensörü (Adafruit 3 mm / 5 mm): verici ile alıcı arasındaki ışın kesilince bildirir.',
  hint: "Alıcı: kırmızı +, siyah -, beyaz/sarı S pinine (tek Smart I/O portu, 3,3V). Verici: kırmızı ve siyahı bir VRM 5V çıkışına ya da başka bir portun + ve - pinlerine bağla.",
  descriptionEn: 'IR break beam sensor (Adafruit 3 mm / 5 mm): reports when the beam between emitter and receiver is cut.',
  hintEn: 'Receiver: red to +, black to -, white/yellow to S on one Smart I/O port (3.3 V). Emitter: red and black to a VRM 5V output or to + and - of another port.',
  shortName: 'Break Beam',
  category: 'sensor',
  width: 8,
  height: 5,
  image: '/devices/ir_break_beam.webp',
  supply: [3.3, 5.5],
  ports: [
    { id: 'pos', label: '+V', kind: 'power_pos', x: 0.6, y: 4.5 },
    { id: 'out', label: 'OUT', kind: 'signal', x: 1.8, y: 4.5 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 3.0, y: 4.5 },
    { id: 'tx_pos', label: 'TX +V', kind: 'power_pos', x: 5.4, y: 4.5 },
    { id: 'tx_neg', label: 'TX GND', kind: 'power_neg', x: 7.0, y: 4.5 },
  ],
}
