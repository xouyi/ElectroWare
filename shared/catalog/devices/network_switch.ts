// Sources:
// https://www.brainboxes.com/product/ethernet-switches/sw-005 (5-port unmanaged 10/100 switch; +5 V to +30 VDC input,
//   reverse polarity protected; removable power terminal; 100.8 x 106.6 x 25.8 mm)
// https://frc-radio.vivid-hosting.net/tech-specs/ports (VH-109 AUX1/AUX2: "Camera, Switch, etc.")
// No image: the body is drawn with captions. The vendor page does not label the power terminal pins or show where the
// ports sit, so the pins are placed on the body edges for wiring only. Every Ethernet port is one network (internal).
import type { DeviceDef } from '../types'

export const networkSwitch: DeviceDef = {
  id: 'network_switch',
  name: 'Brainboxes SW-005 Ethernet Switch',
  description: 'Brainboxes SW-005: radyonun portları yetmediğinde Ethernet cihazlarını çoğaltan 5 portlu switch.',
  hint: "Gücü PDH'de küçük sigortalı bir kanaldan al (5–30V). Bir portu radyonun AUX portuna, diğerlerini kamera gibi cihazlara tak.",
  shortName: 'ETH switch',
  category: 'control',
  width: 13, // 100.8 mm
  height: 13, // 106.6 mm
  supply: [5, 30],
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 5.5, y: 0 },
    { id: 'neg', label: '-', kind: 'power_neg', x: 7.5, y: 0 },
    ...[1, 2, 3, 4, 5].map(i => ({ id: `eth${i}`, label: `ETH${i}`, kind: 'ethernet' as const, x: 2 * i + 0.5, y: 13 })),
  ],
  internal: [['eth1', 'eth2', 'eth3', 'eth4', 'eth5']],
}
