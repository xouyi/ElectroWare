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
  category: 'control',
  width: 6, // 45 mm
  height: 6,
  image: '/devices/rsl.png',
  role: 'rsl',
  ports: [
    { id: 'la', label: 'La', kind: 'signal', x: 2.6, y: 5.75 },
    { id: 'n', label: 'N', kind: 'signal', x: 3.0, y: 5.75 },
    // Lb takes the roboRIO S lead and the La jumper (WPILib wiring diagram).
    { id: 'lb', label: 'Lb', kind: 'signal', x: 3.4, y: 5.75, maxWires: 2 },
  ],
}
