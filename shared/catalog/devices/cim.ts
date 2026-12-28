// Sources (checked 2026-12-28):
// https://www.andymark.com/am-0255 (12 V brushed motor, 2.5 in diameter, 1.245 in shaft, 133 A stall)
// https://web.mae.ufl.edu/designlab/motors/5330%20RPM%20CIM%20Motor%20Specs.pdf (drawing: 5.914 in overall, 2.520 in diameter)
// Side view, shaft on the left, the two leads leaving the rear edge. No lead gauge is given in those sources, so none is stated;
// swapping the leads only turns the motor the other way.
import type { DeviceDef } from '../types'

export const cim: DeviceDef = {
  id: 'cim',
  name: 'CIM Motor',
  shortName: 'CIM',
  description: 'CIM: Koors40, SPARK MAX ya da Talon FXS gibi bir sürücüyle sürülen 12V fırçalı motor.',
  hint: "M+ ve M− uçlarını tek bir sürücünün çıkışına bağla (Koors40'ta M+ ve M−, SPARK MAX'te A ve B). Uçları değiştirmek yalnız dönüş yönünü değiştirir.",
  descriptionEn: 'CIM: 12 V brushed motor driven by a controller such as a Koors40, SPARK MAX or Talon FXS.',
  hintEn: 'Wire M+ and M− to the output of one controller (M+ and M− on a Koors40, A and B on a SPARK MAX). Swapping the leads only reverses the direction.',
  category: 'motor',
  width: 19, // 150.2 mm with the shaft
  height: 8, // 64 mm
  image: '/devices/cim.webp',
  role: 'motor',
  brushed: true,
  ports: [
    { id: 'm_pos', label: 'M+', kind: 'motor_phase', x: 18.6, y: 3.2 },
    { id: 'm_neg', label: 'M-', kind: 'motor_phase', x: 18.6, y: 4.8 },
  ],
}
