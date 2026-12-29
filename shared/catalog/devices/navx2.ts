// Sources:
// https://andymark.com/products/navx2-mxp-robotics-navigation-sensor (5 V, 60 mA; power over USB and/or the MXP connector; product
//   photo: USB Mini-B on a long edge, 34-pin MXP connector on a short edge, two mounting holes on the opposite one)
// https://www.studica.com/images/uploaded/Resources/SR-navx2-mxp_robotics_navigation_sensor_user_guide-9.pdf (plugs into the
//   roboRIO MXP port, two #4-40 screws; or an MXP ribbon extension cable; or USB Mini-B to a roboRIO USB-A port, which also
//   powers it and may be fitted next to MXP as a backup supply)
// Not modelled: the MXP expansion headers on the board (10 DIO, 4 analog in, 2 analog out, I2C, SPI, UART).
// No size is published in the pages above: about 56 x 75 mm, scaled from the product photo by the 0.1 in pitch of its connectors.
// The MXP end is at the bottom, as the board sits on the roboRIO.
import type { DeviceDef } from '../types'

export const navx2: DeviceDef = {
  id: 'navx2',
  name: 'navX2-MXP',
  description: "Kauai Labs / Studica navX2-MXP: robotun yönünü ve dönüşünü ölçen jiroskop (IMU); roboRIO'nun üstüne, MXP portuna takılır.",
  hint: "roboRIO'nun üstüne sürükle: MXP uçları üst üste gelince takılı sayılır, kablo gerekmez. Ya da MXP uzatma kablosu veya USB çek; güç de oradan gelir. Systemcore'da MXP yoktur; Studica'nın 2027 belgeleri navX3'ü anlatır.",
  descriptionEn: 'Kauai Labs / Studica navX2-MXP: a gyro (IMU) that measures the robot\'s heading and rotation; it plugs onto the roboRIO MXP port.',
  hintEn: 'Drag it onto the roboRIO: with the MXP pins on top of each other it counts as plugged in, no wire. Or run an MXP extension cable or USB; both power it. Systemcore has no MXP; Studica\'s 2027 docs cover the navX3.',
  shortName: 'navX2',
  category: 'sensor',
  width: 7, // 56 mm
  height: 9, // 75 mm
  image: '/devices/navx2.webp',
  role: 'mxp_board',
  ports: [
    { id: 'usb', label: 'USB', kind: 'signal', x: 6.6, y: 1.84 },
    { id: 'mxp', label: 'MXP', kind: 'signal', x: 3.5, y: 8.42 },
  ],
}
