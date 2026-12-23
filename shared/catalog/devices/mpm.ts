// Sources:
// https://docs.revrobotics.com/ion-control/mpm/overview (REV-11-1956: 6 output channels, ATM fuses; hero photo: channels
//   numbered 0 nearest the input to 5, red output terminal before black, input + left of -)
// https://docs.revrobotics.com/ion-control/mpm/specs (input 24-8 AWG; latching WAGO outputs 26-16 AWG; 40A total)
// https://www.revrobotics.com/rev-11-1956/ (15A per channel, 40A device; 3.375 x 1.875 in; WAGO 2606 input, 2601 outputs)
// https://www.revrobotics.com/rev-11-1956/ top-view product photo: same order (5 at the top, red housing above black, input + left).
// Portrait: input on the bottom edge, outputs down the right edge, channel 5 at the top. The image is an edit of the
// top-view product photo with all markings removed.
import type { DeviceDef, PortDef, SlotDef } from '../types'

const OUT_AWG: [number, number] = [16, 26]
const IN_AWG: [number, number] = [8, 24]

const nn = (n: number) => String(n).padStart(2, '0')

const ports: PortDef[] = [
  // Port x/y measured from public/devices/mpm.png: input pins on the lever test holes, outputs on the lever ends.
  { id: 'pos', label: '+', kind: 'power_pos', x: 2.35, y: 9.5, awg: IN_AWG },
  { id: 'neg', label: '-', kind: 'power_neg', x: 3.25, y: 9.5, awg: IN_AWG },
  ...Array.from({ length: 6 }, (_, i): PortDef[] => {
    const n = 5 - i, g = `ch${nn(n)}`
    return [
      { id: `${g}_pos`, label: `${n}+`, kind: 'power_pos', x: 5.3, y: +(2.15 + 0.778 * i).toFixed(2), group: g, awg: OUT_AWG },
      { id: `${g}_neg`, label: `${n}-`, kind: 'power_neg', x: 5.3, y: +(2.54 + 0.778 * i).toFixed(2), group: g, awg: OUT_AWG },
    ]
  }).flat(),
]

// Socket centres measured from public/devices/mpm.png: staggered, channel 5 at the top.
const SEAT_Y = [6.19, 5.38, 4.59, 3.8, 3.01, 2.2] // channels 0..5

const slots: SlotDef[] = Array.from({ length: 6 }, (_, n) => ({
  id: `ch${nn(n)}`, group: `ch${nn(n)}`, type: 'atm', maxAmps: 15, switched: false, x: n % 2 ? 2.35 : 1.8, y: SEAT_Y[n]!,
}))

export const mpm: DeviceDef = {
  id: 'mpm',
  name: 'REV Mini Power Module',
  description: "REV Mini Power Module: PDH'nin bir kanalından beslenip altı küçük sigortalı çıkış verir (toplam en çok 40A).",
  hint: "Girişini PDH'nin bir kanalına bağla, sensör gibi küçük yükleri çıkışlara bağla. Motor sürücüleri buraya değil, doğrudan PDH'ye bağlanır.",
  descriptionEn: 'REV Mini Power Module: fed from one PDH channel, gives six small fused outputs (40 A total at most).',
  hintEn: 'Connect the input to a PDH channel and small loads such as sensors to the outputs. Motor controllers go straight to the PDH, never here.',
  abbr: 'MPM',
  category: 'power',
  width: 6, // 47.6 mm
  height: 11, // 85.7 mm
  image: '/devices/mpm.png',
  role: 'sub_pd',
  ports,
  slots,
  internal: [['neg', ...slots.map(s => `${s.group}_neg`)]],
}
