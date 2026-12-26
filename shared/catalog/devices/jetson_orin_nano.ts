// Sources:
// https://developer.nvidia.com/downloads/assets/embedded/secure/jetson/orin_nano/docs/jetson_orin_nano_devkit_carrier_board_specification_sp.pdf
//   (DC jack 9-20 V, 19 V supply in the box; 5.5 x 2.5 mm barrel, centre positive, 3.5 A at most)
// https://docs.nvidia.com/jetson/orin-nano-devkit/user-guide/latest/hardware_layout.html (DC jack, DisplayPort, four USB
//   Type-A, Gigabit Ethernet and USB-C on one edge)
// https://developer.nvidia.com/blog/develop-ai-powered-robots-smart-vision-systems-and-more-with-nvidia-jetson-orin-nano-developer-kit
//   (100 x 79 x 21 mm)
// https://docs.photonvision.org/en/latest/docs/quick-start/wiring.html (a regulator keeps vision up through voltage drops)
// The barrel jack is modelled as its + (centre) and − leads. The USB-C port is not modelled. Own illustration.
import type { DeviceDef } from '../types'

export const jetsonOrinNano: DeviceDef = {
  id: 'jetson_orin_nano',
  name: 'Jetson Orin Nano',
  description: 'NVIDIA Jetson Orin Nano geliştirme kiti: kamera görüntüsünü işleyen koprosesör; 9–20V ile çalışır.',
  hint: "5,5×2,5 mm barrel fişi (orta uç +) PD'de sigortalı bir kanala bağla. Ethernet'i radyoya ya da switch'e tak. PhotonVision, voltaj düşmesine karşı regülatör önerir.",
  descriptionEn: 'NVIDIA Jetson Orin Nano developer kit: a coprocessor that processes camera images; runs on 9–20V.',
  hintEn: 'Feed the 5.5×2.5 mm barrel plug (centre +) from a fused PD channel. Plug Ethernet into the radio or a switch. PhotonVision advises a regulator against voltage drops.',
  shortName: 'Jetson',
  category: 'control',
  width: 13, // 100 mm
  height: 10, // 79 mm
  image: '/devices/jetson_orin_nano.webp',
  role: 'coprocessor',
  supply: [9, 20],
  ports: [
    { id: 'pos', label: '+', kind: 'power_pos', x: 0.9, y: 9.5 },
    { id: 'neg', label: '-', kind: 'power_neg', x: 2, y: 9.5 },
    { id: 'usb0', label: 'USB 0', shortLabel: '0', kind: 'signal', x: 5, y: 9.5 },
    { id: 'usb1', label: 'USB 1', shortLabel: '1', kind: 'signal', x: 6.3, y: 9.5 },
    { id: 'usb2', label: 'USB 2', shortLabel: '2', kind: 'signal', x: 7.6, y: 9.5 },
    { id: 'usb3', label: 'USB 3', shortLabel: '3', kind: 'signal', x: 8.9, y: 9.5 },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 11.2, y: 9.5 },
  ],
  labels: [{ text: 'USB', x: 6.95, y: 7.6 }],
}
