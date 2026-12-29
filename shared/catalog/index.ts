import type { DeviceDef } from './types'
import { arducamOv9281 } from './devices/arducam_ov9281'
import { battery } from './devices/battery'
import { canTerminator } from './devices/can_terminator'
import { cancoder } from './devices/cancoder'
import { canivore } from './devices/canivore'
import { candle } from './devices/candle'
import { canrange } from './devices/canrange'
import { cim } from './devices/cim'
import { compressor } from './devices/compressor'
import { irBreakBeam } from './devices/ir_break_beam'
import { jetsonOrinNano } from './devices/jetson_orin_nano'
import { koors40Can } from './devices/koors40_can'
import { krakenX44 } from './devices/kraken_x44'
import { krakenX60 } from './devices/kraken_x60'
import { lasercan } from './devices/lasercan'
import { ledStrip } from './devices/led_strip'
import { limitSwitch } from './devices/limit_switch'
import { limelight4 } from './devices/limelight_4'
import { mainBreaker } from './devices/main_breaker'
import { minion } from './devices/minion'
import { mpm } from './devices/mpm'
import { mz80 } from './devices/mz80'
import { navx2 } from './devices/navx2'
import { navx3 } from './devices/navx3'
import { networkSwitch } from './devices/network_switch'
import { neo } from './devices/neo'
import { neo550 } from './devices/neo_550'
import { neoVortex } from './devices/neo_vortex'
import { orangePi5 } from './devices/orange_pi_5'
import { pcm } from './devices/pcm'
import { pdh } from './devices/pdh'
import { pdp2 } from './devices/pdp2'
import { ph } from './devices/ph'
import { pigeon2 } from './devices/pigeon2'
import { poeInjector } from './devices/poe_injector'
import { pressureSwitch } from './devices/pressure_switch'
import { radio } from './devices/radio'
import { radioV2 } from './devices/radio_v2'
import { raspberryPi5 } from './devices/raspberry_pi_5'
import { revColorV3 } from './devices/rev_color_v3'
import { revMagneticLimit } from './devices/rev_magnetic_limit'
import { revPressureSensor } from './devices/rev_pressure_sensor'
import { roborio } from './devices/roborio'
import { rsl } from './devices/rsl'
import { servo } from './devices/servo'
import { servoHub } from './devices/servo_hub'
import { servoInjector } from './devices/servo_injector'
import { servoPowerModule } from './devices/servo_power_module'
import { solenoidDouble, solenoidSingle } from './devices/solenoid'
import { sparkFlex } from './devices/spark_flex'
import { sparkLite } from './devices/spark_lite'
import { sparkMax } from './devices/spark_max'
import { systemcore } from './devices/systemcore'
import { talonFxs } from './devices/talon_fxs'
import { thriftyPowerhub } from './devices/thrifty_powerhub'
import { throughBoreEncoder } from './devices/through_bore_encoder'
import { vrm } from './devices/vrm'
import { wago, wagoFamily } from './devices/wago'
import { zincV } from './devices/zinc_v'

export type * from './types'

/** The name for tight places (canvas tag, guide, wire info): abbreviation, else short name, else full name. */
export const shortOf = (d: DeviceDef | undefined) => d?.abbr ?? d?.shortName ?? d?.name

/** The palette's sections, in order. */
export const PALETTE_GROUPS = ['power', 'control', 'motor', 'pneumatics', 'sensor', 'connection'] as const
/** Parts of the air system, listed together whatever their category. */
export const AIR_ROLES: readonly DeviceDef['role'][] = ['pneumatics', 'compressor', 'solenoid', 'pressure_switch', 'pressure_sensor']
// The catalog has no "connection" or "pneumatics" category: those sections go by role.
export const paletteGroup = (d: DeviceDef): (typeof PALETTE_GROUPS)[number] =>
  d.role === 'junction' || d.role === 'terminator' ? 'connection' : AIR_ROLES.includes(d.role) ? 'pneumatics' : d.category

export const catalog: Record<string, DeviceDef> = Object.fromEntries(
  [battery, mainBreaker, pdh, pdp2, thriftyPowerhub, vrm, mpm, roborio, systemcore, radio, radioV2, poeInjector, rsl, canivore, krakenX60, krakenX44, sparkMax, sparkLite, neo, neo550,
    sparkFlex, neoVortex, cancoder, throughBoreEncoder, pigeon2, navx2, navx3, limelight4, networkSwitch, wago, ...wagoFamily, canTerminator,
    mz80, revMagneticLimit, limitSwitch, irBreakBeam, canrange, lasercan, ledStrip, candle, revColorV3, talonFxs, minion, koors40Can, cim,
    zincV, raspberryPi5, orangePi5, jetsonOrinNano, arducamOv9281,
    pcm, ph, compressor, pressureSwitch, revPressureSensor, solenoidSingle, solenoidDouble, servo, servoHub, servoPowerModule, servoInjector]
    .map(d => [d.id, d]),
)
