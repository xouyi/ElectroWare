// Sources:
// https://web.archive.org/web/20230618130945/https://store.ctr-electronics.com/content/user-manual/CANivore%20User's%20Guide.pdf
//   (CTRE CANivore User's Guide, 1/21/2021, archived copy of the official CTRE store URL, which is offline: USB Type-C;
//   section 1.1 photo shows one 4-pin Weidmuller on the bottom edge labelled CANL(G), CANH(Y), V+(R), V-(B) left to right; USB-powered,
//   V+/V- optional for redundancy; software-selectable 120 ohm termination, default on; 2.17 x 1.55 in)
// https://v6.docs.ctr-electronics.com/en/stable/docs/canivore/canivore-intro.html (V+/V- or USB power)
// Portrait: the Weidmuller on the bottom edge in label order. The guide does not show the USB-C end; top edge is assumed.
// The image is an edit of the section 1.1 photo with the printing removed; the light patch on its top edge is not from a
// source and is not a confirmed USB-C position. Checked 2026-12-22: the Phoenix 6 CANivore pages
// (https://v6.docs.ctr-electronics.com/en/stable/docs/canivore/canivore-intro.html, .../canivore-setup.html) have no
// hardware photo, and the CTRE store and its archived copies could not be reached (HTTP 429 / timeouts).
import type { DeviceDef } from '../types'

export const canivore: DeviceDef = {
  id: 'canivore',
  name: 'CTRE CANivore',
  description: "CTRE CANivore: roboRIO'ya USB ile takılan ikinci bir CAN hattı.",
  hint: "USB ucunu roboRIO'nun USB portuna tak; güç de buradan gelir. Kendi CAN zincirini H ve L uçlarından başlat; zincirin iki ucu da sonlandırılmalı.",
  descriptionEn: 'CTRE CANivore: a second CAN bus, plugged into the roboRIO by USB.',
  hintEn: 'Plug the USB lead into the roboRIO USB port; it also supplies power. Start its own CAN chain at H and L; both ends must be terminated.',
  shortName: 'CANivore',
  category: 'control',
  width: 5, // 39.4 mm
  height: 7, // 55.1 mm
  image: '/devices/canivore.webp',
  role: 'can_bridge',
  canTermination: 'switch',
  // Port x/y measured from public/devices/canivore.webp.
  ports: [
    { id: 'usb', label: 'USB-C', kind: 'signal', x: 2.5, y: 0.37 },
    { id: 'can_l', label: 'CANL', kind: 'can_l', x: 1.87, y: 6.62 },
    { id: 'can_h', label: 'CANH', kind: 'can_h', x: 2.3, y: 6.62 },
    { id: 'pos', label: 'V+', kind: 'power_pos', x: 2.72, y: 6.62 },
    { id: 'neg', label: 'V-', kind: 'power_neg', x: 3.1, y: 6.62 },
  ],
}
