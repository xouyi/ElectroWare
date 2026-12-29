// Sources:
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/pinouts.html (port locations, figure 18)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/dimensions.html (port coordinates in mm)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/can.html (L (GRN) above H (YEL); internal 120 ohm termination)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/rsl-port.html (S above GND)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/wiringpower.html (COMBICON V = positive, C = negative)
// https://www.ni.com/docs/en-US/bundle/roborio-20-specs/page/specs.html (14.6 cm x 14.3 cm)
// https://wiki.penfieldrobotics.com/wiki/images/d/d1/RoboRIO_User_Manual.pdf (copy of the NI roboRIO user manual:
//   figure 1 DIO 0 at the top to 9 at the bottom; figure 8 / table 7: each DIO header has S, 5V and GND pins, S furthest
//   from the board edge, GND on it; table 1: the +5 V rail powers DIO and AI sensors)
// https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html (each port: signal, power, ground)
// https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/pinouts.html (the manual's I2C figure: GND, 3.3V, SCL,
//   SDA from the board edge; PWM figure and dimension figure: PWM 0 at the top, S inward, 6V, GND on the edge)
// Power, CAN, RSL, Ethernet, one USB host port, the I2C port, the three pins of every DIO header and the three pins
// of every PWM header are modelled, and the MXP connector as one port; AI and relay are left out. The DIO 5V pins share one rail, the PWM 6V pins another
// and the DIO and PWM GND pins one ground, so each set is joined inside the device.
import type { DeviceDef, PortDef } from '../types'

// PWM headers on the right edge, 0 at the top; rows measured from the image.
const PWM_Y = [7.02, 7.88, 8.74, 9.58, 10.44, 11.28, 12.13, 12.99, 13.85, 14.7]
const pwm: PortDef[] = PWM_Y.flatMap((y, i): PortDef[] => [
  { id: `pwm${i}`, label: `PWM${i} S`, kind: 'signal', x: 15.85, y },
  { id: `pwm${i}_6v`, label: `PWM${i} 6V`, quietLabel: true, kind: 'power_pos', x: 16.13, y },
  { id: `pwm${i}_gnd`, label: `PWM${i} GND`, quietLabel: true, kind: 'power_neg', x: 16.4, y },
])

export const roborio: DeviceDef = {
  id: 'roborio',
  name: 'roboRIO 2.0',
  abbr: 'RIO',
  description: "NI roboRIO 2.0: 2026'ya kadarki robotların ana bilgisayarı. 2027 resmi maçlarında kullanılamaz; yerine Systemcore geldi.",
  hint: "V/C girişini PD'de 10A'lik kendi kanalına bağla. Ethernet'i radyonun RIO portuna, CAN H/L'yi zincire, RSL'yi lambaya bağla. Her DIO başlığında S, 5V ve GND pini var.",
  descriptionEn: 'NI roboRIO 2.0: the main computer of robots up to 2026. Not legal in official 2027 matches; Systemcore replaces it.',
  hintEn: 'Give V/C its own 10 A PD channel. Ethernet goes to the radio RIO port, CAN H/L to the chain, RSL to the lamp. Each DIO header has S, 5V and GND.',
  category: 'control',
  // Square box to match the 1:1 image; the body (146 x 143 mm) fills ~92% of it, the rest is the image margin.
  width: 18,
  height: 18,
  image: '/devices/roborio.webp',
  role: 'controller',
  legalUntil: 2026,
  canTermination: 'fixed',
  // Port x/y measured from public/devices/roborio.webp (1 cell = 1024 / 18 px); conductor order from the sources above.
  ports: [
    { id: 'pos', label: 'V', kind: 'power_pos', x: 4.57, y: 2.3 },
    { id: 'neg', label: 'C', kind: 'power_neg', x: 4.57, y: 2.69 },
    { id: 'can_l', label: 'L (GRN)', kind: 'can_l', x: 1.62, y: 2.95 },
    { id: 'can_h', label: 'H (YEL)', kind: 'can_h', x: 1.62, y: 3.46 },
    // Upper USB-A host port (USB 2.0 host, used by the CANivore).
    { id: 'usb', label: 'USB', kind: 'signal', x: 9.11, y: 1.8 },
    { id: 'ethernet', label: 'Ethernet', kind: 'ethernet', x: 11.37, y: 2.76 },
    { id: 'rsl_s', label: 'S', kind: 'signal', x: 3.25, y: 16.07 },
    { id: 'rsl_gnd', label: 'GND', kind: 'signal', x: 3.25, y: 16.35 },
    // DIO headers: GND on the board edge, then 5V, then S (pins 0.27 cell apart, measured from the image).
    { id: 'dio0', label: 'DIO0 S', kind: 'signal', x: 1.96, y: 7.16 },
    { id: 'dio0_5v', label: 'DIO0 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 7.16 },
    { id: 'dio0_gnd', label: 'DIO0 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 7.16 },
    { id: 'dio1', label: 'DIO1 S', kind: 'signal', x: 1.96, y: 8.02 },
    { id: 'dio1_5v', label: 'DIO1 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 8.02 },
    { id: 'dio1_gnd', label: 'DIO1 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 8.02 },
    { id: 'dio2', label: 'DIO2 S', kind: 'signal', x: 1.96, y: 8.87 },
    { id: 'dio2_5v', label: 'DIO2 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 8.87 },
    { id: 'dio2_gnd', label: 'DIO2 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 8.87 },
    { id: 'dio3', label: 'DIO3 S', kind: 'signal', x: 1.96, y: 9.72 },
    { id: 'dio3_5v', label: 'DIO3 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 9.72 },
    { id: 'dio3_gnd', label: 'DIO3 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 9.72 },
    { id: 'dio4', label: 'DIO4 S', kind: 'signal', x: 1.96, y: 10.58 },
    { id: 'dio4_5v', label: 'DIO4 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 10.58 },
    { id: 'dio4_gnd', label: 'DIO4 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 10.58 },
    { id: 'dio5', label: 'DIO5 S', kind: 'signal', x: 1.96, y: 11.44 },
    { id: 'dio5_5v', label: 'DIO5 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 11.44 },
    { id: 'dio5_gnd', label: 'DIO5 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 11.44 },
    { id: 'dio6', label: 'DIO6 S', kind: 'signal', x: 1.96, y: 12.29 },
    { id: 'dio6_5v', label: 'DIO6 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 12.29 },
    { id: 'dio6_gnd', label: 'DIO6 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 12.29 },
    { id: 'dio7', label: 'DIO7 S', kind: 'signal', x: 1.96, y: 13.14 },
    { id: 'dio7_5v', label: 'DIO7 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 13.14 },
    { id: 'dio7_gnd', label: 'DIO7 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 13.14 },
    { id: 'dio8', label: 'DIO8 S', kind: 'signal', x: 1.96, y: 14.0 },
    { id: 'dio8_5v', label: 'DIO8 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 14.0 },
    { id: 'dio8_gnd', label: 'DIO8 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 14.0 },
    { id: 'dio9', label: 'DIO9 S', kind: 'signal', x: 1.96, y: 14.86 },
    { id: 'dio9_5v', label: 'DIO9 5V', quietLabel: true, kind: 'power_pos', x: 1.7, y: 14.86 },
    { id: 'dio9_gnd', label: 'DIO9 GND', quietLabel: true, kind: 'power_neg', x: 1.43, y: 14.86 },
    { id: 'i2c0_gnd', label: 'I2C GND', quietLabel: true, kind: 'power_neg', x: 1.46, y: 4.64 },
    { id: 'i2c0_3v3', label: 'I2C 3.3V', quietLabel: true, kind: 'power_pos', x: 1.72, y: 4.64 },
    { id: 'i2c0_scl', label: 'I2C SCL', quietLabel: true, kind: 'signal', x: 2.0, y: 4.64 },
    { id: 'i2c0_sda', label: 'I2C SDA', quietLabel: true, kind: 'signal', x: 2.29, y: 4.64 },
    // Centre of the 34-pin MXP connector, for a board plugged onto it (navX2).
    { id: 'mxp', label: 'MXP', quietLabel: true, kind: 'signal', x: 8.9, y: 12.27 },
    ...pwm,
  ],
  internal: [
    Array.from({ length: 10 }, (_, i) => `dio${i}_5v`),
    PWM_Y.map((_, i) => `pwm${i}_6v`),
    [...Array.from({ length: 10 }, (_, i) => `dio${i}_gnd`), ...PWM_Y.map((_, i) => `pwm${i}_gnd`)],
  ],
  labels: [
    { text: 'CAN', x: 1.76, y: 2.4 },
    { text: 'INPUT', x: 4.36, y: 3.9 },
    { text: 'I2C', x: 3.2, y: 4.62 },
    { text: 'RS-232', x: 3.35, y: 5.94 },
    { text: 'DIO', x: 3.0, y: 10.9 },
    { text: 'SPI', x: 13.83, y: 4.1 },
    { text: 'POWER', x: 15.6, y: 2.69 },
    { text: 'STATUS', x: 15.6, y: 3.25 },
    { text: 'RADIO', x: 15.6, y: 4.08 },
    { text: 'COMM', x: 15.6, y: 4.62 },
    { text: 'MODE', x: 15.6, y: 5.19 },
    { text: 'RSL', x: 15.6, y: 6.01 },
    { text: 'PWM', x: 14.85, y: 10.8 },
    { text: 'MXP', x: 8.91, y: 11.34 },
    { text: 'RSL', x: 3.25, y: 15.3 },
    // RSL pin names, always shown so the RSL hookup reads without hovering.
    { text: 'S', x: 3.7, y: 15.95 },
    { text: 'GND', x: 4.15, y: 16.45 },
    { text: 'RELAY', x: 7.11, y: 15.3 },
    { text: 'ANALOG IN', x: 10.74, y: 15.3 },
    { text: 'RESET', x: 13.75, y: 15.3 },
    { text: 'USER', x: 15.3, y: 15.3 },
  ],
}
