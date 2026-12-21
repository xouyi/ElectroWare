import type { DeviceDef } from './types'
import { battery } from './devices/battery'
import { canTerminator } from './devices/can_terminator'
import { cancoder } from './devices/cancoder'
import { krakenX44 } from './devices/kraken_x44'
import { krakenX60 } from './devices/kraken_x60'
import { mainBreaker } from './devices/main_breaker'
import { neo } from './devices/neo'
import { pdh } from './devices/pdh'
import { pigeon2 } from './devices/pigeon2'
import { radio } from './devices/radio'
import { roborio } from './devices/roborio'
import { rsl } from './devices/rsl'
import { sparkMax } from './devices/spark_max'
import { wago } from './devices/wago'

export type * from './types'

export const catalog: Record<string, DeviceDef> = Object.fromEntries(
  [battery, mainBreaker, pdh, roborio, radio, rsl, krakenX60, krakenX44, sparkMax, neo, cancoder, pigeon2, wago, canTerminator]
    .map(d => [d.id, d]),
)
