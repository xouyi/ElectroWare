// Sources:
// https://docs.photonvision.org/en/latest/docs/quick-start/wiring.html (recommended regulator; wire it to the coprocessor's
//   power header pins with 20 or preferably 18 AWG)
// https://reduxroboticsdocs.pages.dev/zinc-v/electrical-specs (input 5.3-16 V, output 5.0-5.4 V, 4 A continuous, 16-24 AWG)
// https://reduxroboticsdocs.pages.dev/zinc-v/getting-started (Weidmuller input block; 5V and GND output solder pads, or USB-C)
// https://reduxroboticsdocs.pages.dev/zinc-v/mechanical (cased: 2.69 x 0.85 x 0.65 in)
// Not modelled: the second input pair for daisy-chaining and the USB-C output. Which end holds which terminal is not
// published in text: input left, output right is assumed, and the picture is our own illustration.
import type { DeviceDef } from '../types'

export const zincV: DeviceDef = {
  id: 'zinc_v',
  name: 'Redux Zinc-V',
  description: 'Redux Zinc-V: 12V aküden koprosesör için 5V üreten buck dönüştürücü; sürekli 4A verir.',
  hint: "VIN+/VIN−'yi PD'de sigortalı bir kanala bağla. 5V ve GND pedlerini koprosesörün güç pinlerine 18–20 AWG kabloyla bağla.",
  descriptionEn: 'Redux Zinc-V: a buck converter that makes 5V for a coprocessor from the 12V battery; 4 A continuous.',
  hintEn: "Feed VIN+/VIN- from a fused PD channel. Wire the 5V and GND pads to the coprocessor's power pins with 18–20 AWG wire.",
  shortName: 'Zinc-V',
  category: 'power',
  width: 9, // 68.3 mm
  height: 3, // 21.6 mm, widened for the pins
  image: '/devices/zinc_v.webp',
  role: 'converter',
  supply: [5.3, 16],
  outputs: [{ group: 'out_5v', volts: 5, maxAmps: 4 }],
  ports: [
    { id: 'pos', label: 'VIN+', kind: 'power_pos', x: 0.6, y: 0.9, awg: [16, 24] },
    { id: 'neg', label: 'VIN-', kind: 'power_neg', x: 0.6, y: 2.1, awg: [16, 24] },
    { id: 'out_5v_pos', label: '5V', kind: 'power_pos', x: 8.4, y: 0.9, group: 'out_5v', awg: [18, 20] },
    { id: 'out_5v_neg', label: 'GND', kind: 'power_neg', x: 8.4, y: 2.1, group: 'out_5v', awg: [18, 20] },
  ],
}
