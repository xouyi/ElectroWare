// Sources:
// https://www.chiefdelphi.com/t/wcp-2025-26-product-release-updates/504530?page=8 ("PoE Injector Cable (WCP-2142)", listed
//   with WCP's FRC radio); https://docs.wcproducts.com/welcome/frc-build-system/electronics-and-pneumatics/miscellaneous
//   (the cable is an FRC Radio accessory)
// https://frc-radio.vivid-hosting.net/overview/wiring-your-radio (the RIO port takes passive PoE, also together with the
//   12V input if both are the same source and voltage)
// https://frc-radio.vivid-hosting.net/tech-specs/ports (RIO port: 4.5-19 V input)
// https://docs.revrobotics.com/ion-control/accessories/poe-injector-cable (passive 12V injector cables: plug the powered
//   end into the radio only, other devices can be permanently damaged)
// 2026 Game Manual R616, R617, R703: https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm
// WCP publishes no size, wire gauge or lead layout that could be read: the footprint and the picture are our own.
import type { DeviceDef } from '../types'

export const poeInjector: DeviceDef = {
  id: 'poe_injector',
  name: 'WCP PoE Injector Cable',
  description: 'Pasif PoE enjektörü (WCP-2142): PD\'den gelen 12V\'u Ethernet kablosuna bindirir; radyo veri ve gücü tek kablodan alır.',
  hint: "12V uçlarını PD'de 10A'lik ayrı kanala bağla. Kontrolcüyü ETH IN'e, PoE OUT fişini yalnız radyonun RIO portuna tak; başka cihaz zarar görebilir.",
  descriptionEn: 'Passive PoE injector (WCP-2142): puts 12V from the PD onto an Ethernet cable, so the radio gets data and power on one lead.',
  hintEn: "Put the 12V leads on their own 10 A PD channel. Plug the controller into ETH IN and PoE OUT only into the radio's RIO port; others can be damaged.",
  shortName: 'PoE injector',
  category: 'control',
  width: 8,
  height: 4,
  image: '/devices/poe_injector.webp',
  role: 'poe_injector',
  ports: [
    { id: 'pos', label: '12V +', kind: 'power_pos', x: 0.6, y: 0.7 },
    { id: 'neg', label: '12V -', kind: 'power_neg', x: 0.6, y: 1.7 },
    { id: 'data', label: 'ETH IN', kind: 'ethernet', x: 0.6, y: 3.2 },
    { id: 'poe', label: 'PoE OUT', kind: 'ethernet', x: 7.4, y: 2 },
  ],
  internal: [['data', 'poe']],
}
