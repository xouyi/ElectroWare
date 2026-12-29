// Sources:
// https://cdn-shop.adafruit.com/datasheets/WS2812B.pdf (WS2812B supply 3.5-5.3 V)
// https://docs.wpilib.org/en/stable/docs/software/hardware-apis/misc/addressable-leds.html (power from an external 5 V
//   regulator such as the CTRE VRM 5V output, not the robot controller; data from a signal pin; grounds tied together)
// https://ctre.download/files/user-manual/CANdle%20User's%20Guide.pdf (section 2.3: a 5 V strip on a CANdle takes
//   5VOUT, DOUT and -VOUT)
// A generic strip; its LED count is a field of the part on the canvas (the `ledCurrent` rule).
import type { DeviceDef } from '../types'

export const ledStrip: DeviceDef = {
  id: 'led_strip',
  name: 'Addressable LED Strip (WS2812B)',
  description: 'Adreslenebilir 5V LED şeridi (WS2812B): her LED’in rengi tek veri teliyle ayrı ayrı ayarlanır.',
  hint: "5V'u VRM 5V/2A çıkışından ya da CANdle'dan ver (Systemcore'dan değil). DIN'i bir Smart I/O S pinine ya da CANdle DOUT'a bağla, GND'yi aynı portun - pini ile ortakla. Uzun şerit 2A'i aşar.",
  descriptionEn: 'Addressable 5V LED strip (WS2812B): the colour of every LED is set on one data wire.',
  hintEn: 'Feed 5V from the VRM 5V/2A output or a CANdle (not the Systemcore). DIN goes to a Smart I/O S pin or CANdle DOUT; share GND with the - pin of that port. Long strips pass 2A.',
  shortName: 'LED Strip',
  category: 'control',
  width: 10,
  height: 3,
  image: '/devices/led_strip.webp',
  supply: [3.5, 5.3],
  ports: [
    { id: 'pos', label: '+5V', kind: 'power_pos', x: 0.4, y: 0.8 },
    { id: 'din', label: 'DIN', kind: 'signal', x: 0.4, y: 1.5 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 0.4, y: 2.2, maxWires: 2 },
  ],
}
