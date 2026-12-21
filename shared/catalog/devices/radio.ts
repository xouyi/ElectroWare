// Sources:
// https://frc-radio.vivid-hosting.net/tech-specs/ports (RIO, AUX1, AUX2, DS Ethernet ports; port photos with 12V - + terminal)
// https://frc-radio.vivid-hosting.net/tech-specs/cad-files-and-drawings (4.525 x 2.126 in; power on the RIO/AUX2 end)
// https://frc-radio.vivid-hosting.net/overview/wiring-your-radio (12V Weidmuller DC input, passive PoE input on RIO)
// Top view: DS and AUX1 on the left end, 12V (+ above -), RIO and AUX2 on the right end.
import type { DeviceDef } from '../types'

export const radio: DeviceDef = {
  id: 'radio',
  name: 'Vivid-Hosting VH-109 Radio',
  category: 'control',
  width: 14, // 115 mm
  height: 7, // 54 mm
  role: 'radio',
  ports: [
    { id: 'ds', label: 'DS', kind: 'ethernet', x: 0, y: 2.5 },
    { id: 'aux1', label: 'AUX1', kind: 'ethernet', x: 0, y: 4.5 },
    { id: 'pos', label: '12V +', kind: 'power_pos', x: 14, y: 1.25 },
    { id: 'neg', label: '12V -', kind: 'power_neg', x: 14, y: 2 },
    { id: 'rio', label: 'RIO', kind: 'ethernet', x: 14, y: 3.5 },
    { id: 'aux2', label: 'AUX2', kind: 'ethernet', x: 14, y: 5.5 },
  ],
}
