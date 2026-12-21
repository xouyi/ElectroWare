// Sources:
// https://docs.wpilib.org/en/stable/docs/controls-overviews/control-system-hardware.html (Allen-Bradley 855PB-B12ME522 or AndyMark am-3583)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html
//   (terminals La, N (center), Lb; roboRIO black to N, red to Lb, La-Lb jumpered)
// https://www.rockwellautomation.com/en-us/products/details.855PB-B12ME522.html (45 mm diameter)
import type { DeviceDef } from '../types'

export const rsl: DeviceDef = {
  id: 'rsl',
  name: 'Robot Signal Light',
  category: 'control',
  width: 6, // 45 mm
  height: 6,
  role: 'rsl',
  ports: [
    { id: 'la', label: 'La', kind: 'signal', x: 2, y: 6 },
    { id: 'n', label: 'N', kind: 'signal', x: 3, y: 6 },
    // Lb takes the roboRIO S lead and the La jumper (WPILib wiring diagram).
    { id: 'lb', label: 'Lb', kind: 'signal', x: 4, y: 6, maxWires: 2 },
  ],
}
