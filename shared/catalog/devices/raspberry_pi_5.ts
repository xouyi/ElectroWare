// Sources:
// https://www.raspberrypi.com/documentation/computers/raspberry-pi.html (5 V; low-voltage detection below 4.63 V; the GPIO
//   5 V pins accept power)
// https://www.raspberrypi.com/news/introducing-raspberry-pi-5/ (four USB ports; Ethernet in the bottom right corner)
// https://pip.raspberrypi.com/documents/RP-008347-DS-1-raspberry-pi-5-mechanical-drawing.pdf (85 x 56 mm)
// https://docs.photonvision.org/en/latest/docs/quick-start/wiring.html (regulator wired to the power header pins, 18-20 AWG)
// https://docs.photonvision.org/en/latest/docs/quick-start/common-setups.html (Pi 5 runs AprilTag streams)
// Power is modelled on the GPIO 5 V and GND pins (not USB-C). No maximum input voltage is published: 5.1 V, the output of
// the official 27 W supply, is used. The picture is our own illustration; the pins are spread wider than the header.
import type { DeviceDef } from '../types'

export const raspberryPi5: DeviceDef = {
  id: 'raspberry_pi_5',
  name: 'Raspberry Pi 5',
  description: 'Raspberry Pi 5: PhotonVision çalıştıran koprosesör; USB kameradan gördüklerini ağ üzerinden robota gönderir.',
  hint: "GPIO 5V ve GND pinlerini 5V regülatör çıkışına bağla (USB-C değil); 12V verme. Kamerayı USB'ye tak. Ethernet'i radyoya ya da switch'e tak.",
  descriptionEn: 'Raspberry Pi 5: a coprocessor running PhotonVision; it sends what its USB camera sees to the robot over the network.',
  hintEn: 'Power the GPIO 5V and GND pins (not USB-C) from a 5V regulator, never 12V. Plug the camera into USB and Ethernet into the radio or a switch.',
  shortName: 'Raspberry Pi',
  category: 'control',
  width: 11, // 85 mm
  height: 7, // 56 mm
  image: '/devices/raspberry_pi_5.webp',
  role: 'coprocessor',
  supply: [4.63, 5.1],
  ports: [
    { id: 'pos', label: '5V', kind: 'power_pos', x: 1.5, y: 0.6, awg: [18, 20] },
    { id: 'neg', label: 'GND', kind: 'power_neg', x: 3, y: 0.6, awg: [18, 20] },
    { id: 'usb0', label: 'USB 0', shortLabel: '0', kind: 'signal', x: 10.4, y: 1 },
    { id: 'usb1', label: 'USB 1', shortLabel: '1', kind: 'signal', x: 10.4, y: 2 },
    { id: 'usb2', label: 'USB 2', shortLabel: '2', kind: 'signal', x: 10.4, y: 3 },
    { id: 'usb3', label: 'USB 3', shortLabel: '3', kind: 'signal', x: 10.4, y: 4 },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 10.3, y: 5.7 },
  ],
  labels: [{ text: 'USB', x: 8.6, y: 2.5 }],
}
