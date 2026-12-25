// Sources:
// https://api.ctr-electronics.com/phoenix6/stable/csharp/api/CTRE.Phoenix6.Signals.MotorArrangementValue.html
//   (Minion_JST: leads red = terminal A, black = terminal B, white = terminal C)
// https://ctre.download/files/user-manual/Talon%20FXS%20User's%20Guide.pdf (section 1.8: 6-pin JST carries the hall and
//   temperature sensors; section 2.2 wiring figure)
// https://store.ctr-electronics.com/products/minion-brushless-motor (12 AWG leads, 6-pin JST)
// https://www.chiefdelphi.com/t/the-minion-motor/473781 (about 38 mm diameter x 72.5 mm)
// Not settled: the footprint comes from the forum post; no official drawing was readable.
import type { DeviceDef } from '../types'

export const minion: DeviceDef = {
  id: 'minion',
  name: 'Minion Brushless Motor',
  description: 'CTRE Minion: Talon FXS ile sürülen küçük fırçasız motor.',
  hint: "Kırmızı, siyah, beyaz faz tellerini aynı Talon FXS'in A, B, C uçlarına, 6 pinli sensör kablosunu JST portuna tak. Motor PDH'ye doğrudan bağlanmaz.",
  descriptionEn: 'CTRE Minion: small brushless motor driven by a Talon FXS.',
  hintEn: 'Connect the red, black and white phase wires to A, B, C of one Talon FXS and the 6-pin sensor cable to its JST port. Never wire it to the PDH.',
  shortName: 'Minion',
  category: 'motor',
  width: 9, // 72.5 mm
  height: 5, // 38 mm
  image: '/devices/minion.png',
  role: 'motor',
  ports: [
    { id: 'a', label: 'A (red)', shortLabel: 'A', kind: 'motor_phase', x: 8.6, y: 0.9, awg: [12, 12] },
    { id: 'b', label: 'B (black)', shortLabel: 'B', kind: 'motor_phase', x: 8.6, y: 1.9, awg: [12, 12] },
    { id: 'c', label: 'C (white)', shortLabel: 'C', kind: 'motor_phase', x: 8.6, y: 2.9, awg: [12, 12] },
    { id: 'jst', label: 'JST', kind: 'signal', x: 8.6, y: 4.1 },
  ],
}
