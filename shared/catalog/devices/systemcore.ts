// Sources:
// https://downloads.limelightvision.io/cad/SYSTEMCORE_SIMPLIFIED_STEP.step (Limelight's production model, 2026-11-19, linked
//   from https://docs.limelightvision.io/docs/resources/downloads: 135.5 x 71.5 mm body and every connector position)
// https://downloads.limelightvision.io/documents/systemcore_specifications_june15_2025_alpha.pdf (alpha data sheet, still the
//   only one: 5-26 V input, 40 W max, 120 ohm on each of the 5 CAN buses, 3.3 V VOUT 1 A shared by I/O and I2C, RSL 10 V 100 mA)
// https://docs.wpilib.org/en/latest/docs/controls-overviews/control-system-hardware.html (top photo of the production unit with
//   the printed pin names: PWR/BRIDGE L H over + -; CAN L/G over H/Y; RSL + over -; Smart I/O S, +, -; I2C C, D, +, -)
// https://docs.wpilib.org/en/latest/docs/hardware/sensors/digital-inputs-hardware.html (Smart I/O: signal, 3.3 V, ground)
// https://docs.wpilib.org/en/latest/docs/hardware/sensors/serial-buses.html (I2C order C, D, +, -; USB-A host ports; CAN S0-S4)
// https://downloads.limelightvision.io/documents/systemcore_motioncore_cable_specifications.pdf (Micro-Fit+ power lead: 20 AWG,
//   contacts 20-24 AWG; Molex SL CAN and I/O leads: 22 AWG)
// https://community.firstinspires.org/control-system-update-first-tech-challenge-edition (power only through PWR/BRIDGE
//   Micro-Fit+, CAN on 2-pin Molex SL)
// Left out: the CAN pins of PWR/BRIDGE (used only with a Motioncore) and the USB-C LINK port (data only, for a laptop).
// Image: orthographic render of the STEP model above, brightened, with the printed logos covered. The model has no
// contacts: pin rows are centred on each connector at the connector's pitch (Molex SL 2.54 mm, Micro-Fit+ 3.0 mm), and the
// column inside a connector follows the photo.
import type { DeviceDef } from '../types'

const RANGE = (n: number) => Array.from({ length: n }, (_, i) => i)

export const systemcore: DeviceDef = {
  id: 'systemcore',
  name: 'Systemcore',
  description: "Limelight Systemcore: roboRIO'nun yerini alan ana bilgisayar. 5 CAN hattı, 6 Smart I/O, 4 USB, Ethernet ve dahili IMU. 2027 FRC sezonunda tek yasal kontrolcü; 2026 resmi maçlarında kullanılamaz.",
  hint: "PWR + ve - uçlarını regülatörsüz, PDH'de kendi kanalına bağla. Ethernet radyonun RIO portuna, CAN zinciri S0'dan PDH'ye, RSL + ve - lambaya. Smart I/O 3,3V verir, 5V değil.",
  descriptionEn: 'Limelight Systemcore: the main computer that replaces the roboRIO. 5 CAN buses, 6 Smart I/O, 4 USB, Ethernet and a built-in IMU. The only legal FRC controller in 2027; not legal in official 2026 matches.',
  hintEn: 'Feed PWR + and - from its own PDH channel, no regulator. Ethernet to the radio RIO port, the CAN chain from S0 to the PDH, RSL + and - to the lamp. Smart I/O supplies 3.3 V, not 5 V.',
  category: 'control',
  width: 17, // 135.5 mm
  height: 9, // 71.5 mm
  image: '/devices/systemcore.png',
  role: 'controller',
  legalFrom: 2027,
  canTermination: 'fixed',
  supply: [5, 26],
  // Connector centres measured in the STEP model, mm / 8.
  ports: [
    { id: 'pos', label: 'PWR +', shortLabel: '+', kind: 'power_pos', awg: [20, 24], x: 3.54, y: 1.16 },
    { id: 'neg', label: 'PWR -', shortLabel: '-', kind: 'power_neg', awg: [20, 24], x: 3.92, y: 1.16 },
    { id: 'can_l_s0', label: 'CAN S0 L', shortLabel: 'L', kind: 'can_l', x: 7.81, y: 0.77 },
    { id: 'can_h_s0', label: 'CAN S0 H', shortLabel: 'H', kind: 'can_h', x: 7.81, y: 1.09 },
    { id: 'can_l_s1', label: 'CAN S1 L', shortLabel: 'L', kind: 'can_l', x: 9.52, y: 0.77 },
    { id: 'can_h_s1', label: 'CAN S1 H', shortLabel: 'H', kind: 'can_h', x: 9.52, y: 1.09 },
    { id: 'can_l_s2', label: 'CAN S2 L', shortLabel: 'L', kind: 'can_l', x: 11.23, y: 0.77 },
    { id: 'can_h_s2', label: 'CAN S2 H', shortLabel: 'H', kind: 'can_h', x: 11.23, y: 1.09 },
    { id: 'can_l_s3', label: 'CAN S3 L', shortLabel: 'L', kind: 'can_l', x: 12.94, y: 0.77 },
    { id: 'can_h_s3', label: 'CAN S3 H', shortLabel: 'H', kind: 'can_h', x: 12.94, y: 1.09 },
    { id: 'can_l_s4', label: 'CAN S4 L', shortLabel: 'L', kind: 'can_l', x: 14.66, y: 0.77 },
    { id: 'can_h_s4', label: 'CAN S4 H', shortLabel: 'H', kind: 'can_h', x: 14.66, y: 1.09 },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 15.83, y: 3.71 },
    { id: 'usb0', label: 'USB 0', shortLabel: '0', kind: 'signal', x: 9.56, y: 7.45 },
    { id: 'usb1', label: 'USB 1', shortLabel: '1', kind: 'signal', x: 10.95, y: 7.45 },
    { id: 'usb2', label: 'USB 2', shortLabel: '2', kind: 'signal', x: 12.35, y: 7.45 },
    { id: 'usb3', label: 'USB 3', shortLabel: '3', kind: 'signal', x: 13.75, y: 7.45 },
    { id: 'rsl_s', label: 'RSL +', shortLabel: '+', kind: 'signal', x: 0.94, y: 7.06 },
    { id: 'rsl_gnd', label: 'RSL -', shortLabel: '-', kind: 'signal', x: 0.94, y: 7.37 },
    { id: 'io0', label: 'IO0 S', shortLabel: '0', kind: 'signal', x: 2.59, y: 7.62 },
    { id: 'io0_3v3', label: 'IO0 +', quietLabel: true, kind: 'power_pos', x: 2.59, y: 7.94 },
    { id: 'io0_gnd', label: 'IO0 -', quietLabel: true, kind: 'power_neg', x: 2.59, y: 8.26 },
    { id: 'io1', label: 'IO1 S', shortLabel: '1', kind: 'signal', x: 3.48, y: 7.62 },
    { id: 'io1_3v3', label: 'IO1 +', quietLabel: true, kind: 'power_pos', x: 3.48, y: 7.94 },
    { id: 'io1_gnd', label: 'IO1 -', quietLabel: true, kind: 'power_neg', x: 3.48, y: 8.26 },
    { id: 'io2', label: 'IO2 S', shortLabel: '2', kind: 'signal', x: 4.38, y: 7.62 },
    { id: 'io2_3v3', label: 'IO2 +', quietLabel: true, kind: 'power_pos', x: 4.38, y: 7.94 },
    { id: 'io2_gnd', label: 'IO2 -', quietLabel: true, kind: 'power_neg', x: 4.38, y: 8.26 },
    { id: 'io3', label: 'IO3 S', shortLabel: '3', kind: 'signal', x: 5.27, y: 7.62 },
    { id: 'io3_3v3', label: 'IO3 +', quietLabel: true, kind: 'power_pos', x: 5.27, y: 7.94 },
    { id: 'io3_gnd', label: 'IO3 -', quietLabel: true, kind: 'power_neg', x: 5.27, y: 8.26 },
    { id: 'io4', label: 'IO4 S', shortLabel: '4', kind: 'signal', x: 6.17, y: 7.62 },
    { id: 'io4_3v3', label: 'IO4 +', quietLabel: true, kind: 'power_pos', x: 6.17, y: 7.94 },
    { id: 'io4_gnd', label: 'IO4 -', quietLabel: true, kind: 'power_neg', x: 6.17, y: 8.26 },
    { id: 'io5', label: 'IO5 S', shortLabel: '5', kind: 'signal', x: 7.07, y: 7.62 },
    { id: 'io5_3v3', label: 'IO5 +', quietLabel: true, kind: 'power_pos', x: 7.07, y: 7.94 },
    { id: 'io5_gnd', label: 'IO5 -', quietLabel: true, kind: 'power_neg', x: 7.07, y: 8.26 },
    { id: 'i2c0_scl', label: 'I2C0 C', quietLabel: true, kind: 'signal', x: 14.95, y: 6.39 },
    { id: 'i2c0_sda', label: 'I2C0 D', quietLabel: true, kind: 'signal', x: 14.95, y: 6.71 },
    { id: 'i2c0_3v3', label: 'I2C0 +', quietLabel: true, kind: 'power_pos', x: 14.95, y: 7.03 },
    { id: 'i2c0_gnd', label: 'I2C0 -', quietLabel: true, kind: 'power_neg', x: 14.95, y: 7.34 },
    { id: 'i2c1_scl', label: 'I2C1 C', quietLabel: true, kind: 'signal', x: 15.85, y: 6.39 },
    { id: 'i2c1_sda', label: 'I2C1 D', quietLabel: true, kind: 'signal', x: 15.85, y: 6.71 },
    { id: 'i2c1_3v3', label: 'I2C1 +', quietLabel: true, kind: 'power_pos', x: 15.85, y: 7.03 },
    { id: 'i2c1_gnd', label: 'I2C1 -', quietLabel: true, kind: 'power_neg', x: 15.85, y: 7.34 },
  ],
  // One 3.3 V rail (data sheet: shared between all I/O and I2C ports) and one ground.
  internal: [
    [...RANGE(6).map(i => `io${i}_3v3`), ...RANGE(2).map(i => `i2c${i}_3v3`)],
    [...RANGE(6).map(i => `io${i}_gnd`), ...RANGE(2).map(i => `i2c${i}_gnd`)],
  ],
  labels: [
    { text: 'PWR/BRIDGE', x: 3.72, y: 2.43 },
    { text: 'LINK', x: 5.84, y: 1.97 },
    { text: 'S0', x: 7.88, y: 1.78 },
    { text: 'S1', x: 9.59, y: 1.78 },
    { text: 'S2', x: 11.31, y: 1.78 },
    { text: 'S3', x: 13.02, y: 1.78 },
    { text: 'S4', x: 14.73, y: 1.78 },
    { text: 'CAN BUS', x: 11.28, y: 2.22 },
    { text: 'SYSTEMCORE', x: 11.22, y: 3.72 },
    { text: 'RSL', x: 1.02, y: 6.28 },
    { text: 'SMART I/O', x: 4.89, y: 6.4 },
    { text: 'USB', x: 11.66, y: 6.03 },
    { text: 'I2C', x: 15.48, y: 5.66 },
  ],
}
