// Sources:
// https://docs.limelightvision.io/docs/docs-limelight/getting-started/limelight-4
//   ("Buck-Boost with 5V-26V Operation"; Weidmuller power input port; "Run two 18-20AWG wires" to a PDP/PDH/Mini PDP
//   slot with a 5A or 10A breaker; Gigabit Ethernet RJ45 port, "POE is no longer supported"; "Run an ethernet cable from
//   your Limelight to your robot radio"; footprint 80.11 x 48.11 mm)
// No image: the body is drawn with captions. The pins are placed on the body edges for wiring; the docs give no
// connector positions, so they do not mark where the ports sit on the real camera.
import type { DeviceDef } from '../types'

export const limelight4: DeviceDef = {
  id: 'limelight_4',
  name: 'Limelight 4',
  description: "Limelight 4: hedefleri ve AprilTag'leri tanıyan akıllı kamera; sonuçları ağ üzerinden robota gönderir.",
  hint: "Güç uçlarını PDH'de 5A ya da 10A korumalı bir kanala 18–20 AWG kabloyla bağla. Ethernet'i radyonun AUX portuna ya da radyoya bağlı bir switch'e tak; PoE desteklenmez.",
  shortName: 'Limelight 4',
  category: 'sensor',
  width: 10, // 80.11 mm
  height: 6, // 48.11 mm
  supply: [5, 26],
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 0, y: 2.5, awg: [18, 20] },
    { id: 'neg', label: '-', kind: 'power_neg', x: 0, y: 3.5, awg: [18, 20] },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 10, y: 3 },
  ],
}
