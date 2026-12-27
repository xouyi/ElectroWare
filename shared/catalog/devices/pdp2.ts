// Sources:
// https://store.ctr-electronics.com/products/pdp-2 (24 ATO-size 40A channels for breakers and fuses, 4/6 AWG input, 9.21 x 4.08 in; product photos)
// https://ctre.download/files/user-manual/PDP%202.0%20User's%20Guide.pdf (lever WAGO outputs 10-22 AWG, strip 3/8 in, M6 input bolts at 2.5 Nm max)
// https://www.chiefdelphi.com/t/ctr-electronics-2024-25-new-products/473711 (CTRE: no CAN capability and no CAN terminating resistor)
// https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm (R609 allows it; R619 ATO breakers 40A, R620 ATC/ATO fuses 10A)
// Layout follows the product photos, turned to portrait: channels 11..0 down the right edge (red above black),
// 12..23 down the left edge (black above red), two blocks of six per side, battery studs at the bottom.
import type { DeviceDef, PortDef, SlotDef } from '../types'

const AWG: [number, number] = [10, 22]
const nn = (n: number) => String(n).padStart(2, '0')
// Row 0..11 from the top of an edge; the two WAGO blocks of six channels start at 2.8 and 14.3. Drawn the same in pdp2.webp.
const rowY = (row: number) => (row < 6 ? 2.8 : 14.3) + (row % 6) * 1.88
const rowOf = (n: number) => (n < 12 ? 11 - n : n - 12)

function channel(n: number): PortDef[] {
  const g = `ch${nn(n)}`
  const x = n < 12 ? 12.1 : 0.9
  const y = rowY(rowOf(n))
  const posY = n < 12 ? y : y + 0.94
  const negY = n < 12 ? y + 0.94 : y
  return [
    { id: `${g}_pos`, label: `${n}+`, kind: 'power_pos', x, y: posY, group: g, awg: AWG },
    { id: `${g}_neg`, label: `${n}-`, kind: 'power_neg', x, y: negY, group: g, awg: AWG },
  ]
}

const slots: SlotDef[] = Array.from({ length: 24 }, (_, n) => ({
  id: `ch${nn(n)}`,
  group: `ch${nn(n)}`,
  x: n < 12 ? 8.15 : 4.85,
  y: rowY(rowOf(n)) + 0.47,
  type: 'ato',
  maxAmps: 40,
  switched: false,
}))

export const pdp2: DeviceDef = {
  id: 'pdp2',
  name: 'CTRE Power Distribution Panel 2.0',
  // Not `abbr`: the palette chip takes 2-5 capitals or digits, "PDP 2.0" is how the part is called.
  shortName: 'PDP 2.0',
  description: 'CTRE Power Distribution Panel 2.0: akünün gücünü 24 sigortalı kanalla her yüke dağıtır. CAN bağlantısı ve akım ölçümü yoktur.',
  hint: 'Ana girişe ana şalter (+) ve akü (−) gelir. Her yükü kendi kanalının + ve − terminaline bağla, yuvasına şalter tak. CAN zinciri buraya gelmez; sonuna 120 Ω sonlandırıcı tak.',
  descriptionEn: 'CTRE Power Distribution Panel 2.0: splits battery power into 24 fused channels for every load. It has no CAN and no current readings.',
  hintEn: 'The main input takes the main breaker (+) and battery (−). Wire each load to its channel\'s + and − and fit a breaker. CAN does not come here; end the chain with 120 Ω.',
  category: 'power',
  width: 13, // 103.6 mm (4.08 in)
  height: 29, // 233.9 mm (9.21 in)
  image: '/devices/pdp2.webp',
  role: 'pd',
  ports: [
    ...Array.from({ length: 24 }, (_, n) => channel(n)).flat(),
    { id: 'main_pos', label: '+', kind: 'power_pos', stud: true, x: 9.5, y: 27.6, awg: [4, 6] },
    { id: 'main_neg', label: '-', kind: 'power_neg', stud: true, x: 3.5, y: 26.8, awg: [4, 6] },
  ],
  slots,
  internal: [['main_neg', ...slots.map(s => `${s.group}_neg`)]],
}
