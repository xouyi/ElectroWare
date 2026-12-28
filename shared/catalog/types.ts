/** 'any' (WAGO) connects to every kind. */
export type PortKind = 'power_pos' | 'power_neg' | 'can_h' | 'can_l' | 'motor_phase' | 'signal' | 'ethernet' | 'any'

export interface PortDef {
  /** Unique inside the device, e.g. "ch07_pos". */
  id: string
  /** Text printed on the device. */
  label: string
  /** Shorter text drawn beside the pin when the printed captions already name the group; messages use `label`. */
  shortLabel?: string
  /** Label shows only while the pin is hovered: for headers too dense to label every pin at once. */
  quietLabel?: boolean
  kind: PortKind
  /** Grid cells from the device's top-left corner; may be fractional. */
  x: number
  y: number
  /** Pairs a channel's positive and negative terminal with its fuse slot, e.g. "ch07". */
  group?: string
  /** Accepted wire gauge range [thickest, thinnest] in AWG. */
  awg?: [number, number]
  /** Wires this terminal accepts; default 1. */
  maxWires?: number
  /** A stud or screw terminal that takes a ring terminal. */
  stud?: boolean
}

export interface SlotDef {
  id: string
  group: string
  type: 'ato' | 'atm'
  maxAmps: number
  switched: boolean
  /** Centre of the fuse seat in the device picture, grid cells from the top-left corner. */
  x: number
  y: number
}

export interface DeviceDef {
  id: string
  name: string
  /** What the part is and does, in Turkish (shown in the inspector). */
  description?: string
  /** How the part is wired, in Turkish, 1-3 short sentences (shown in the inspector as "Nasıl bağlanır"). */
  hint?: string
  /** The same two texts in English. */
  descriptionEn?: string
  hintEn?: string
  /** Short name drawn on the body on the canvas. */
  shortName?: string
  /** Abbreviation the FRC community really uses (PDH, RSL); wins over `shortName` where space is tight and shows as a chip in the palette. */
  abbr?: string
  category: 'power' | 'control' | 'motor' | 'sensor'
  /** Grid cells. */
  width: number
  height: number
  image?: string
  ports: PortDef[]
  /** Text printed on the device that is not a port label, in grid cells (text centre). */
  labels?: { text: string; x: number; y: number }[]
  slots?: SlotDef[]
  role?: 'battery' | 'main_breaker' | 'pd' | 'controller' | 'radio' | 'rsl' | 'motor_controller' | 'motor'
    | 'can_device' | 'junction' | 'terminator' | 'regulator' | 'sub_pd' | 'can_bridge'
    | 'converter' | 'coprocessor' | 'usb_camera' | 'poe_injector'
    | 'pneumatics' | 'compressor' | 'pressure_switch' | 'pressure_sensor' | 'solenoid' | 'servo' | 'servo_power'
  /** Output port groups of a part that is itself fed from the PD: their voltage and current limit in amps. */
  outputs?: { group: string; volts: number; maxAmps: number }[]
  /** First FRC season (year) the part is legal in, when that is after 2026. */
  legalFrom?: number
  /** Last FRC season (year) the part is legal in, when a later one is announced to drop it. */
  legalUntil?: number
  canTermination?: 'fixed' | 'switch'
  /** Caption per port `group`, drawn beside the group on a body without an image (default: from the port labels). */
  groupLabels?: Record<string, string>
  /** Port groups wired together inside the device. */
  internal?: string[][]
  /** A brushed DC motor, or a controller that drives only those: two leads (`m_pos`, `m_neg`) instead of three phases. */
  brushed?: boolean
  /** Motor and controller in one body (Kraken). */
  integratedMotor?: boolean
  /** Motor outputs a brushed (two-lead) motor may use; absent: the controller cannot drive one. */
  brushedOutputs?: string[]
  /** Accepted supply voltage [min, max] in volts, when the device does not run on the 12V system voltage. */
  supply?: [number, number]
  /** Amps a servo draws when stalled, at 6 V. */
  stallAmps?: number
  /** Draws little enough to run from a controller's sensor supply pin (LaserCAN: 40 mA), though it is not a header sensor. */
  headerPower?: boolean
  /** Steady current in amps, only where the vendor states one. */
  draw?: number
  /** Current rating in amps of a junction (WAGO); a breaker above it on the circuit gets a warning. */
  maxAmps?: number
}
