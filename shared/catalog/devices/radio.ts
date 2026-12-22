// Sources:
// https://frc-radio.vivid-hosting.net/tech-specs/ports (RIO, AUX1, AUX2, DS Ethernet ports; port photos with 12V - + terminal)
// https://frc-radio.vivid-hosting.net/tech-specs/cad-files-and-drawings (4.525 x 2.126 in; power on the RIO/AUX2 end)
// https://frc-radio.vivid-hosting.net/overview/wiring-your-radio (12V Weidmuller DC input, passive PoE input on RIO)
//   (drawing end views: two Ethernet ports on the DS end; on the other end the power block nearest the top edge, then two
//   Ethernet ports; the top view shows only the power block sticking out of that end)
// Top view: DS and AUX1 on the left end, 12V (+ above -), RIO and AUX2 on the right end. The port photos show the left
// end as DS | AUX1 and the right end as AUX2 | RIO | - + when facing each end, which gives this top-to-bottom order.
// The Ethernet jacks sit in the end faces and are not visible from above: their pins sit on the body edge at the jack
// centres taken from the drawing's end views. The image is drawn from the mechanical drawing's top view.
import type { DeviceDef } from '../types'

export const radio: DeviceDef = {
  id: 'radio',
  name: 'Vivid-Hosting VH-109 Radio',
  shortName: 'VH-109 radio',
  description: 'Vivid-Hosting VH-109: robotu sahaya ve sürücü istasyonuna bağlayan Wi-Fi radyo.',
  hint: "12V girişini PDH'de 10A'lik kendi kanalına bağla. roboRIO'yu RIO portuna, kamera gibi cihazları AUX1 ya da AUX2 portuna Ethernet ile tak.",
  category: 'control',
  width: 14, // 115 mm
  height: 7, // 54 mm
  image: '/devices/radio.png',
  role: 'radio',
  // Port x/y measured from public/devices/radio.png.
  ports: [
    { id: 'ds', label: 'DS', kind: 'ethernet', x: 0.6, y: 2.61 },
    { id: 'aux1', label: 'AUX1', kind: 'ethernet', x: 0.6, y: 4.39 },
    { id: 'pos', label: '12V +', kind: 'power_pos', x: 13.34, y: 1.78 },
    { id: 'neg', label: '12V -', kind: 'power_neg', x: 13.34, y: 2.17 },
    { id: 'rio', label: 'RIO', kind: 'ethernet', x: 13.15, y: 3.26 },
    { id: 'aux2', label: 'AUX2', kind: 'ethernet', x: 13.15, y: 5.08 },
  ],
}
