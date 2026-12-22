// Sources:
// https://docs.limelightvision.io/docs/docs-limelight/getting-started/limelight-4
//   ("Buck-Boost with 5V-26V Operation"; Weidmuller power input port; "Run two 18-20AWG wires" to a PDP/PDH/Mini PDP
//   slot with a 5A or 10A breaker; Gigabit Ethernet RJ45 port, "POE is no longer supported"; "Run an ethernet cable from
//   your Limelight to your robot radio"; footprint 80.11 x 48.11 mm)
// https://docs.limelightvision.io/assets/images/LL4DrawingSmall-77204dc41050ce0bebb1d0bca3921930.png (drawing: the
//   Weidmuller power plug is on the right end face, + above -, near the top, as marked beside it on the front face; the
//   RJ45 Ethernet jack is on the bottom face, about 78% of the way from the left; USB-C on the top face)
// Front-face view (camera side). The image is a hand-drawn illustration, not a photo, dimensioned from the drawing's
// front view (80.11 x 48.11 mm, corner holes 72 x 40 mm apart, finned panel, light window, lens); no logo is drawn.
// The connectors are on the end and bottom faces and cannot be seen from the front, so the pins sit on the body edges
// where the drawing puts them.
import type { DeviceDef } from '../types'

export const limelight4: DeviceDef = {
  id: 'limelight_4',
  name: 'Limelight 4',
  description: "Limelight 4: hedefleri ve AprilTag'leri tanıyan akıllı kamera; sonuçları ağ üzerinden robota gönderir.",
  hint: "Güç uçlarını PDH'de 5A ya da 10A korumalı bir kanala 18–20 AWG kabloyla bağla. Ethernet'i radyonun AUX portuna ya da radyoya bağlı bir switch'e tak; PoE desteklenmez.",
  descriptionEn: 'Limelight 4: a smart camera that finds targets and AprilTags and sends the results to the robot over the network.',
  hintEn: 'Power it from a PDH channel protected at 5 A or 10 A with 18–20 AWG wire. Plug Ethernet into a radio AUX port or a switch on the radio; PoE is not supported.',
  shortName: 'Limelight 4',
  category: 'sensor',
  width: 10, // 80.11 mm
  height: 6, // 48.11 mm
  image: '/devices/limelight_4.png',
  supply: [5, 26],
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 9.7, y: 1.36, awg: [18, 20] },
    { id: 'neg', label: '-', kind: 'power_neg', x: 9.7, y: 1.87, awg: [18, 20] },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 7.6, y: 5.82 },
  ],
}
