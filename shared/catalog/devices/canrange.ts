// Sources:
// https://ctre.download/files/user-manual/CANrange%20User's%20Guide.pdf (Rev 1.4: 6-16 V, 50-60 mA at 12 V; four
//   Weidmuller push-in terminals printed L(G), H(Y), +V, GND on the front (section 1.1 photo); 14-24 AWG, strip at most
//   3/8 in; no built-in 120 ohm; 1.36 x 0.71 x 1.45 in)
// There is one terminal per CAN line: the guide has the incoming and outgoing wire joined (soldered) into one end, so
// each CAN pin takes two wires here.
import type { DeviceDef } from '../types'

export const canrange: DeviceDef = {
  id: 'canrange',
  name: 'CANrange',
  description: 'CTRE CANrange: uçuş süresi (ToF) mesafe sensörü; ölçtüğü mesafeyi CAN üzerinden bildirir.',
  hint: "+V ve GND'yi PDH'de sigortalı bir kanala bağla (6–16V). CANH/CANL'de tek terminal var: giren ve çıkan teli birleştirip (lehimleyip) aynı terminale tak.",
  descriptionEn: 'CTRE CANrange: time-of-flight distance sensor; reports the distance over CAN.',
  hintEn: 'Feed +V and GND from a fused PDH channel (6-16V). There is one CANH and one CANL terminal: join (solder) the incoming and outgoing wires into it.',
  category: 'sensor',
  width: 5, // 34.5 mm
  height: 5, // 36.8 mm
  image: '/devices/canrange.png',
  role: 'can_device',
  supply: [6, 16],
  ports: [
    { id: 'can_l', label: 'L(G)', kind: 'can_l', x: 1.6, y: 4.75, maxWires: 2 },
    { id: 'can_h', label: 'H(Y)', kind: 'can_h', x: 2.2, y: 4.75, maxWires: 2 },
    { id: 'pos', label: '+V', kind: 'power_pos', x: 2.8, y: 4.75, awg: [14, 24] },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 3.4, y: 4.75, awg: [14, 24] },
  ],
}
