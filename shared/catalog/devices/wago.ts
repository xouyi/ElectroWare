// Sources (WAGO product pages; size = width x depth of the top view, 8 mm per cell, minimum 2 cells; amps = IEC rated current):
// https://www.wago.com/global/221-413 (3-conductor, 24-12 AWG, 32 A, 18.8 x 18.6 mm)
// https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-412 (2-conductor, 24-12 AWG, 32 A, 13.1 x 18.6 mm)
// https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-415 (5-conductor, 24-12 AWG, 32 A, 30 x 18.6 mm)
// https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-612 (2-conductor, 20-10 AWG, 41 A, 16 x 21.1 mm)
// https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-613 (3-conductor, 20-10 AWG, 41 A, 22.9 x 21.1 mm)
// https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-615 (5-conductor, 20-10 AWG, 41 A, 36.7 x 21.1 mm)
// https://www.wago.com/global/installation-terminal-blocks-and-connectors/inline-splicing-connector-with-levers/p/221-2411 (inline, max 4 mm2, 32 A, 8.1 x 35.5 mm;
//   the AWG range is not stated on the page, so the 221-4xx range is assumed)
// https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html (Wago 221 inline splicing in the kitbot)
// All clamps are one conductor; it carries whatever is spliced into it, so ports use the any kind.
// The 221-413 keeps the original id `wago` (saved projects reference it).
// Images: WAGO's own top-view product renders (2000 px gallery images on the product pages above, e.g.
// https://www.wago.com/medias/2000-9334688-DE.jpg for the 221-413; 221-412 2000-9334684, 221-415 2000-9334692,
// 221-612 2000-9334709, 221-613 2000-9334713, 221-615 2000-9334717, 221-2411 2000-14322212), turned so the wire entries
// face down (the inline 221-2411 lies horizontally) and cut out with scripts/device-image.sh. The printed WAGO 221 mark
// is on the real part. Ports sit on the wire entry openings, one per pole across the measured body.
import type { DeviceDef, PortDef } from '../types'

const AWG_4: [number, number] = [12, 24]
const AWG_6: [number, number] = [10, 20]

// `body` = [left, right, bottom] of the body in public/devices/<id>.webp, in cells.
function splice(id: string, model: string, w: number, h: number, n: number, awg: [number, number], maxAmps: number,
  body: [number, number, number]): DeviceDef {
  // Clamps along the bottom edge, one entry opening per pole; ports are numbered 1..n.
  const [x0, x1, yb] = body
  const ports: PortDef[] = Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`, label: String(i + 1), kind: 'any', x: +(x0 + (i + 0.5) * (x1 - x0) / n).toFixed(2), y: +(yb - 0.12).toFixed(2), awg,
  }))
  return {
    id, name: `WAGO ${model} Splicing Connector`, shortName: id === 'wago' ? 'WAGO' : model, category: 'power', width: w, height: h, role: 'junction',
    image: `/devices/${id}.webp`,
    description: `WAGO ${model}: kabloları vidasız birleştiren ${n} girişli, kollu ek klemensi (${awg[1]}–${awg[0]} AWG, en çok ${maxAmps} A).`,
    descriptionEn: `WAGO ${model}: a ${n}-port lever connector that joins wires without screws (${awg[1]}–${awg[0]} AWG, ${maxAmps} A max).`,
    hint: "Kolu kaldır, soyulmuş kabloyu sonuna kadar it, kolu kapat. İçeride bütün girişler birbirine bağlıdır; PD'de terminal başına tek kablo kuralı için bununla ek yap.",
    hintEn: "Lift the lever, push the stripped wire all the way in, close the lever. All ports are connected inside; use it to splice, because a PD terminal takes only one wire.",
    ports, internal: [ports.map(p => p.id)], maxAmps,
  }
}

export const wago = splice('wago', '221-413', 2, 2, 3, AWG_4, 32, [0.07, 1.93, 1.87])
export const wagoFamily: DeviceDef[] = [
  splice('wago_221_412', '221-412', 2, 2, 2, AWG_4, 32, [0.31, 1.69, 1.93]),
  splice('wago_221_415', '221-415', 4, 2, 5, AWG_4, 32, [0.41, 3.59, 1.93]),
  splice('wago_221_612', '221-612', 2, 3, 2, AWG_6, 41, [0.07, 1.93, 2.75]),
  splice('wago_221_613', '221-613', 3, 3, 3, AWG_6, 41, [0.11, 2.89, 2.81]),
  splice('wago_221_615', '221-615', 5, 3, 5, AWG_6, 41, [0.18, 4.82, 2.86]),
  {
    id: 'wago_221_2411', name: 'WAGO 221-2411 Inline Splicing Connector', shortName: '221-2411', category: 'power',
    width: 4, height: 2, role: 'junction', maxAmps: 32, // 35.5 x 8.1 mm
    image: '/devices/wago_221_2411.webp',
    descriptionEn: 'WAGO 221-2411: an inline lever connector that joins two wires end to end (32 A max).',
    description: 'WAGO 221-2411: iki kabloyu uç uca birleştiren hat içi kollu ek klemensi (en çok 32 A).',
    hintEn: 'Lift the levers, push a wire fully into each end, close them. Used to extend a wire or to join motor leads to controller leads.',
    hint: 'Kolları kaldır, kabloları iki uçtan sonuna kadar it, kolları kapat. Bir kabloyu uzatmak ya da motor ucunu sürücü kablosuna eklemek için kullanılır.',
    ports: [
      // Wire entries at the two ends of the body in public/devices/wago_221_2411.webp.
      { id: 'p1', label: 'IN', kind: 'any', x: 0.25, y: 1, awg: AWG_4 },
      { id: 'p2', label: 'OUT', kind: 'any', x: 3.75, y: 1, awg: AWG_4 },
    ],
    internal: [['p1', 'p2']],
  },
]
