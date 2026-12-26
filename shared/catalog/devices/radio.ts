// Sources:
// https://frc-radio.vivid-hosting.net/tech-specs/ports (RIO, AUX1, AUX2, DS Ethernet ports; port photos with 12V - + terminal)
// https://frc-radio.vivid-hosting.net/tech-specs/cad-files-and-drawings (4.525 x 2.126 in; power on the RIO/AUX2 end)
// https://frc-radio.vivid-hosting.net/overview/wiring-your-radio (12V Weidmuller DC input, passive PoE input on RIO)
//   (drawing end views: two Ethernet ports on the DS end; on the other end the power block nearest the top edge, then two
//   Ethernet ports; the top view shows only the power block sticking out of that end)
// Top view: DS and AUX1 on the left end, 12V (+ above -), RIO and AUX2 on the right end. The port photos show the left
// end as DS | AUX1 and the right end as AUX2 | RIO | - + when facing each end, which gives this top-to-bottom order.
// https://4239402461-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FzaDthb1gXvbj84qIfOUE%2Fuploads%2F7SwC2htYS7YBcCqqIZgD%2FVH-109_01012024.STEP?alt=media
//   (Vivid-Hosting's STEP model, linked from the CAD page above)
// The Ethernet jacks sit in the end faces and cannot be seen from above, so the image is an unfolded drawing rendered
// from the STEP model: the top view in the middle, each end face folded out beside its end (top edge toward the top
// view). The model has no colours: body drawn black, jacks grey, power terminal green. Pins sit on the jacks and the
// terminal in the folded-out end faces.
import type { DeviceDef } from '../types'

export const radio: DeviceDef = {
  id: 'radio',
  name: 'Vivid-Hosting VH-109 Radio',
  shortName: 'VH-109 radio',
  description: 'Vivid-Hosting VH-109: robotu sahaya ve sürücü istasyonuna bağlayan Wi-Fi radyo.',
  hint: "Gücü 12V girişinden (PD'de 10A'lik ayrı kanal) ve/veya RIO'ya pasif PoE enjektörüyle ver. roboRIO'yu RIO'ya (ya da enjektöre), kamerayı AUX1/AUX2'ye tak.",
  descriptionEn: 'Vivid-Hosting VH-109: the Wi-Fi radio that links the robot to the field and the driver station.',
  hintEn: 'Power it from the 12V input (own 10 A PD channel) and/or a passive PoE injector on RIO. Connect the roboRIO to RIO (or the injector), cameras to AUX1/AUX2.',
  category: 'control',
  width: 14, // 115 mm body; the image also carries the two unfolded end faces, so it is drawn at about 2/3 scale
  height: 7, // 54 mm
  image: '/devices/radio.webp',
  role: 'radio',
  // Port x/y measured from public/devices/radio.webp: Ethernet pins on the jacks of the unfolded end faces, power pins on
  // the green terminal of the right end face.
  ports: [
    { id: 'ds', label: 'DS', kind: 'ethernet', x: 1.42, y: 2.85 },
    { id: 'aux1', label: 'AUX1', kind: 'ethernet', x: 1.42, y: 4.01 },
    { id: 'pos', label: '12V +', kind: 'power_pos', x: 12.72, y: 2.35 },
    { id: 'neg', label: '12V -', kind: 'power_neg', x: 12.72, y: 2.63 },
    { id: 'rio', label: 'RIO', kind: 'ethernet', x: 12.52, y: 3.49 },
    { id: 'aux2', label: 'AUX2', kind: 'ethernet', x: 12.52, y: 4.54 },
  ],
}
