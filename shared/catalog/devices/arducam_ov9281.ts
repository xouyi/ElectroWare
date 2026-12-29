// Sources:
// https://docs.photonvision.org/en/latest/docs/quick-start/common-setups.html (Arducam; OV9281 for AprilTags)
// https://core-electronics.com.au/120fps-global-shutter-usb-camera.html (reseller page for Arducam B0332, Arducam's own
//   page refuses automated reads: 38 x 38 mm, USB 2.0, 5 V from USB, 200 mA at most, 1 m cable)
// Own illustration, lens side; the pin sits on the bottom edge where the cable is drawn leaving.
import type { DeviceDef } from '../types'

export const arducamOv9281: DeviceDef = {
  id: 'arducam_ov9281',
  name: 'Arducam OV9281',
  description: 'Arducam OV9281: global shutter, siyah-beyaz USB kamera; PhotonVision ile AprilTag takibinde kullanılır.',
  hint: "USB kablosunu koprosesörün (Raspberry Pi, Jetson) ya da Systemcore'un USB portuna tak; güç de buradan gelir.",
  descriptionEn: 'Arducam OV9281: a global-shutter monochrome USB camera, used with PhotonVision for AprilTag tracking.',
  hintEn: 'Plug its USB lead into a USB port of the coprocessor (Raspberry Pi, Jetson) or the Systemcore; it also supplies power.',
  shortName: 'OV9281',
  category: 'sensor',
  width: 5, // 38 mm
  height: 5, // 38 mm
  image: '/devices/arducam_ov9281.webp',
  role: 'usb_camera',
  ports: [{ id: 'usb', label: 'USB', kind: 'signal', x: 2.5, y: 4.6 }],
}
