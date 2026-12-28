// Sources:
// https://www.andymark.com/products/nason-pressure-switch (am-2006, Nason SM-2B-115R/443: SPST normally closed, opens at
//   115 psi rising, two #8-32 screw terminals, 1/8 in NPT)
// https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-pneumatics-pcm.html (no polarity; ring or spade terminals)
// 2026 FRC Game Manual R805, R812 (this switch, or the REV analog sensor on a PH)
// The terminals carry no names; "1" and "2" are ours. Body size is not published: the footprint is approximate.
import type { DeviceDef } from '../types'

export const pressureSwitch: DeviceDef = {
  id: 'pressure_switch',
  name: 'Nason Pressure Switch',
  shortName: 'Pressure SW',
  description: 'Nason basınç şalteri (115 psi, normalde kapalı): basınç dolunca açılır ve PCM/PH kompresörü durdurur.',
  hint: "İki ucunu kompresörü süren PCM'in PRESSURE SW ya da PH'nin dijital sensör girişine bağla; yönü fark etmez. Vidalara halka ya da çatal pabuç kullan.",
  descriptionEn: 'Nason pressure switch (115 psi, normally closed): it opens at full pressure and the PCM/PH stops the compressor.',
  hintEn: 'Wire both terminals to PRESSURE SW on the PCM or the digital sensor input on the PH that runs the compressor; either way round. Use ring or spade terminals.',
  category: 'sensor',
  width: 4,
  height: 5,
  image: '/devices/pressure_switch.webp',
  role: 'pressure_switch',
  ports: [
    { id: 'a', label: '1', kind: 'signal', x: 1.2, y: 0.6 },
    { id: 'b', label: '2', kind: 'signal', x: 2.8, y: 0.6 },
  ],
}
