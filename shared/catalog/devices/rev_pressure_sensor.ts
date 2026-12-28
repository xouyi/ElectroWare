// Sources:
// https://www.revrobotics.com/rev-11-1107/ (5 V supply, 0.5-4.5 V output for 0-200 psi, 0.1 in pitch PWM-style connector)
// https://docs.revrobotics.com/ion-control-system/ph/gs/wiring (signal, power and ground on the PH analog port)
// 2026 FRC Game Manual R812 (it may replace the pressure switch on analog input 0 of a PH, not on a PCM)
// Dimensions are not published: the footprint is approximate.
import type { DeviceDef } from '../types'

export const revPressureSensor: DeviceDef = {
  id: 'rev_pressure_sensor',
  name: 'REV Analog Pressure Sensor',
  shortName: 'Air Sensor',
  description: "REV analog basınç sensörü: 0–200 psi basıncı 0,5–4,5V olarak verir. PH'nin 0 numaralı analog girişinde basınç şalterinin yerine geçer.",
  hint: "S, 5V ve GND uçlarını REV Pneumatic Hub'ın aynı analog portuna tak. Kompresörü bu sensör yönetecekse port 0 olmalı; PCM'de kullanılamaz.",
  descriptionEn: 'REV analog pressure sensor: gives 0–200 psi as 0.5–4.5V. On analog input 0 of the PH it can replace the pressure switch.',
  hintEn: 'Plug S, 5V and GND into one analog port of the REV Pneumatic Hub. It must be port 0 if it controls the compressor; it does not work on a PCM.',
  category: 'sensor',
  width: 4,
  height: 5,
  image: '/devices/rev_pressure_sensor.webp',
  role: 'pressure_sensor',
  supply: [4.5, 5.5],
  ports: [
    { id: 'sig', label: 'S', kind: 'signal', x: 1, y: 0.5 },
    { id: 'pos', label: '5V', kind: 'power_pos', x: 2, y: 0.5 },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 3, y: 0.5 },
  ],
}
