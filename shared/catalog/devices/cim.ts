// Sources:
// https://www.andymark.com/am-0255 (12 V brushed motor, 2.5 in diameter, two #10-32 holes on a 2 in bolt circle; no lead
//   gauge or length published, so the leads carry no AWG range)
// https://docs.revrobotics.com/brushless/spark-max/gs/wiring (brushed motor: M+ red to A, M- black to B, C unused)
// https://api.ctr-electronics.com/phoenix6/latest/csharp/api/CTRE.Phoenix6.Signals.BrushedMotorWiringValue.html
//   (Talon FXS: red/black on A/B, A/C or B/C)
// Self-drawn rear view: round end cap with the two leads leaving at the bottom. Not a measured drawing.
import type { DeviceDef } from '../types'

export const cim: DeviceDef = {
  id: 'cim',
  name: 'CIM Motor',
  shortName: 'CIM',
  description: 'CIM: iki kablolu fırçalı DC motor. SPARK MAX ya da Talon FXS ile sürülür.',
  hint: "Kırmızı kabloyu sürücünün A, siyahı B ucuna bağla, C boş kalır. SPARK Flex fırçalı motoru Dock olmadan süremez. Motor PD'ye doğrudan bağlanmaz.",
  descriptionEn: 'CIM: brushed DC motor with two leads, driven by a SPARK MAX or a Talon FXS.',
  hintEn: 'Connect the red lead to A and the black lead to B of one controller; C stays empty. A SPARK Flex needs its Dock for brushed motors. Never wire it to the PD.',
  category: 'motor',
  width: 8, // 63.5 mm diameter
  height: 10, // end cap plus the lead stubs
  image: '/devices/cim.webp',
  role: 'motor',
  ports: [
    { id: 'a', label: 'M+ (red)', shortLabel: 'M+', kind: 'motor_phase', x: 2.75, y: 9.4 },
    { id: 'b', label: 'M- (black)', shortLabel: 'M-', kind: 'motor_phase', x: 5.25, y: 9.4 },
  ],
}
