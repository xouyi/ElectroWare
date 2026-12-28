// Sources (checked 2026-12-28; the vendor's documentation still covers the first version only):
// https://wcproducts.com/products/frc-radio-v2 (WCP-2212: 4.5-60 VDC, 802.3at input on ROBOT, 802.3at output on AUX1 and AUX2;
//   product renders: DS | AUX1 on one end, AUX2 | ROBOT | 12V - + on the other)
// https://andymark.com/products/vivid-hosting-vh-109-frc-radio-v2 (passive PoE input; 0.5 A at 12 V)
// https://www.chiefdelphi.com/t/v2-radio-updates-pre-orders/524419 (vendor post: about 119.2 x 52 x 32 mm; the switch ships on passive
//   PoE, and on 802.3at the radio does not start from a 12 V passive injector)
// https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2 (legal for 2027, V1 and V1.5 stay legal)
// Top view with both end faces unfolded, laid out like the first version (radio.ts): the ports sit in the same places. `rio` is the
// port printed ROBOT, so the radio rules read both versions alike.
import type { DeviceDef } from '../types'

export const radioV2: DeviceDef = {
  id: 'radio_v2',
  name: 'Vivid-Hosting VH-109 Radio V2',
  shortName: 'VH-109 V2',
  description: 'VH-109 V2: robotu sahaya bağlayan Wi-Fi radyonun yeni sürümü. 2027 sezonu için onaylandı; V1 ve V1.5 de yasal kalıyor (Çin hariç).',
  hint: "Gücü 12V girişinden (PD'de 10A'lik ayrı kanal) ve/veya ROBOT portuna pasif PoE enjektörüyle ver; enjektörle alttaki anahtar pasifte kalsın. Kontrolcü ROBOT'a, kamera AUX1/AUX2'ye.",
  descriptionEn: 'VH-109 V2: the new version of the Wi-Fi radio that links the robot to the field. Approved for 2027; V1 and V1.5 stay legal (except in China).',
  hintEn: 'Power it from the 12V input (own 10 A PD channel) and/or a passive PoE injector on ROBOT; keep the switch below on passive for that. Controller to ROBOT, cameras to AUX1/AUX2.',
  category: 'control',
  width: 14, // 119 mm body with the two end faces folded out, at about 2/3 scale
  height: 7,
  image: '/devices/radio_v2.webp',
  role: 'radio',
  legalFrom: 2027,
  supply: [4.5, 60],
  ports: [
    { id: 'ds', label: 'DS', kind: 'ethernet', x: 1.42, y: 2.85 },
    { id: 'aux1', label: 'AUX1', kind: 'ethernet', x: 1.42, y: 4.01 },
    { id: 'pos', label: '12V +', kind: 'power_pos', x: 12.72, y: 2.3 },
    { id: 'neg', label: '12V -', kind: 'power_neg', x: 12.72, y: 2.66 },
    { id: 'rio', label: 'ROBOT', kind: 'ethernet', x: 12.52, y: 3.49 },
    { id: 'aux2', label: 'AUX2', kind: 'ethernet', x: 12.52, y: 4.62 },
  ],
}
