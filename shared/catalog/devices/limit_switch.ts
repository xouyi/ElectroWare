// Sources:
// https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html (a switch goes between the S and
//   ground pins of a DIO port; the port's pull-up makes the second supply wire unnecessary)
// https://components.omron.com/eu-en/products/switches/V (V-series basic switch, e.g. V-156: COM, NO, NC terminals)
// A generic micro switch rather than the REV Touch Sensor, which REV rates for 3.3 V at most. NC is left out.
// Not settled: the footprint is that of a typical V-type body; it was not checked against a drawing.
import type { DeviceDef } from '../types'

export const limitSwitch: DeviceDef = {
  id: 'limit_switch',
  name: 'Mechanical Limit Switch',
  description: 'Mekanik limit anahtarı (mikro anahtar): kola basılınca COM ile NO uçlarını birleştirir.',
  hint: "İki kablo: COM'u Systemcore Smart I/O portunun - pinine, NO'yu S pinine bağla; besleme gerekmez. Basılınca değer false okunur.",
  descriptionEn: 'Mechanical limit switch (micro switch): pressing the lever joins its COM and NO terminals.',
  hintEn: 'Two wires: COM to the - pin of a Systemcore Smart I/O port, NO to the S pin; no supply needed. It reads false when pressed.',
  shortName: 'Limit SW',
  category: 'sensor',
  width: 4,
  height: 3,
  image: '/devices/limit_switch.webp',
  ports: [
    { id: 'com', label: 'COM', kind: 'power_neg', x: 0.9, y: 2.7 },
    { id: 'no', label: 'NO', kind: 'signal', x: 3.1, y: 2.7 },
  ],
}
