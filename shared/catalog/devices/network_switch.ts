// Sources:
// https://www.brainboxes.com/product/ethernet-switches/sw-005 (5-port unmanaged 10/100 switch; +5 V to +30 VDC input,
//   reverse polarity protected; removable power terminal; 100.8 x 106.6 x 25.8 mm)
// https://frc-radio.vivid-hosting.net/tech-specs/ports (VH-109 AUX1/AUX2: "Camera, Switch, etc.")
// https://www.brainboxes.com/wp-content/uploads/2021/10/brainboxes-sw-005-5x-port-10100-unmanaged-ethernet-switch-dual-redundant.jpg
//   (Brainboxes' straight front photo, used as the image as-is after cut-out: ETH 1 and ETH 2 on the top edge, the green
//   3-pin power terminal at the top right marked FE | -V | +V, ETH 3 to ETH 5 on the bottom edge)
// The functional-earth (FE) pin is not modelled. Pins sit on the terminal screws and on the jacks of the top edge; the
// bottom jacks face down and are hidden, so their pins sit on the bottom edge under their printed names.
// Every Ethernet port is one network (internal).
import type { DeviceDef } from '../types'

export const networkSwitch: DeviceDef = {
  id: 'network_switch',
  name: 'Brainboxes SW-005 Ethernet Switch',
  description: 'Brainboxes SW-005: radyonun portları yetmediğinde Ethernet cihazlarını çoğaltan 5 portlu switch.',
  hint: "Gücü PD'de küçük sigortalı bir kanaldan al (5–30V). Bir portu radyonun AUX portuna, diğerlerini kamera gibi cihazlara tak.",
  descriptionEn: 'Brainboxes SW-005: a 5-port switch for when the radio has too few Ethernet ports.',
  hintEn: 'Power it from a small fused PD channel (5–30V). One port goes to a radio AUX port, the others to devices such as cameras.',
  shortName: 'ETH switch',
  category: 'control',
  width: 13, // 100.8 mm
  height: 13, // 106.6 mm
  image: '/devices/network_switch.webp',
  supply: [5, 30],
  ports: [
    // Port x/y measured from public/devices/network_switch.webp.
    { id: 'pos', label: '+V', kind: 'power_pos', x: 9.43, y: 1.26 },
    { id: 'neg', label: '-V', kind: 'power_neg', x: 8.89, y: 1.26 },
    { id: 'eth1', label: 'ETH1', kind: 'ethernet', x: 3.71, y: 1.5 },
    { id: 'eth2', label: 'ETH2', kind: 'ethernet', x: 5.5, y: 1.5 },
    { id: 'eth3', label: 'ETH3', kind: 'ethernet', x: 4.11, y: 12.0 },
    { id: 'eth4', label: 'ETH4', kind: 'ethernet', x: 5.97, y: 12.0 },
    { id: 'eth5', label: 'ETH5', kind: 'ethernet', x: 7.83, y: 12.0 },
  ],
  internal: [['eth1', 'eth2', 'eth3', 'eth4', 'eth5']],
}
