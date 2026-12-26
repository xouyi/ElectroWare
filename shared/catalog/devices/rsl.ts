// Sources:
// https://docs.wpilib.org/en/stable/docs/controls-overviews/control-system-hardware.html (Allen-Bradley 855PB-B12ME522 or AndyMark am-3583)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html
//   (terminals La, N (center), Lb; roboRIO black to N, red to Lb, La-Lb jumpered)
// https://www.rockwellautomation.com/en-us/products/details.855PB-B12ME522.html (45 mm diameter)
// Side view drawn from the WPILib Allen-Bradley photo (https://docs.wpilib.org/en/stable/_images/rsl-allenbradley.jpg), lens
// recoloured orange. The three terminals sit in the base below the stem; N is the centre one (WPILib). Which outer one is
// La and which Lb is not shown in any source; La is drawn on the left. Checked 2026-12-22: the WPILib wiring photo
// (https://docs.wpilib.org/en/stable/_images/rsl.jpg) shows no terminal markings, and Rockwell's product page and
// literature returned 403/404. Electrically it does not matter: La and Lb are jumpered and both carry the roboRIO S lead.
import type { DeviceDef } from '../types'

export const rsl: DeviceDef = {
  id: 'rsl',
  name: 'Robot Signal Light',
  abbr: 'RSL',
  description: 'Robot Signal Light: robotun açık ve etkin olduğunu gösteren, kurallarca zorunlu turuncu uyarı lambası.',
  hint: "roboRIO'nun RSL çıkışından S ucunu Lb'ye, GND ucunu N'ye bağla. La ile Lb arasına kısa bir köprü kablosu tak; R709 lambanın sabit yanması için bu köprüyü ister.",
  descriptionEn: 'Robot Signal Light: the orange warning lamp the rules require, showing the robot is on and enabled.',
  hintEn: 'From the roboRIO RSL output connect S to Lb and GND to N. Put a short jumper between La and Lb; R709 needs it for the light to stay solid.',
  category: 'control',
  width: 6, // 45 mm
  height: 6,
  image: '/devices/rsl.webp',
  role: 'rsl',
  ports: [
    // La and Lb each take the jumper plus, on one of them, the roboRIO S lead (WPILib uses Lb, others La).
    { id: 'la', label: 'La', kind: 'signal', x: 2.6, y: 5.75, maxWires: 2 },
    { id: 'n', label: 'N', kind: 'signal', x: 3.0, y: 5.75 },
    { id: 'lb', label: 'Lb', kind: 'signal', x: 3.4, y: 5.75, maxWires: 2 },
  ],
  // Terminal names, always shown (staggered: the pins are 0.4 cell apart) so the hookup reads without hovering.
  labels: [
    { text: 'La', x: 2.45, y: 5.3 },
    { text: 'N', x: 3.0, y: 4.95 },
    { text: 'Lb', x: 3.55, y: 5.3 },
  ],
}
