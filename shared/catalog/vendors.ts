import { catalog } from './index'

// Plain-text maker per device id (names as on the vendors' own product pages and the WPILib docs).
const VENDORS: Record<string, string> = {
  battery: '12V SLA',
  main_breaker: 'Eaton Bussmann',
  limelight_4: 'Limelight Vision',
  network_switch: 'Brainboxes',
  pdh: 'REV Robotics',
  vrm: 'CTR Electronics',
  mpm: 'REV Robotics',
  roborio: 'National Instruments',
  systemcore: 'Limelight Vision',
  radio: 'Vivid-Hosting',
  rsl: 'Allen-Bradley',
  canivore: 'CTR Electronics',
  kraken_x60: 'WestCoast Products / CTR Electronics',
  kraken_x44: 'WestCoast Products / CTR Electronics',
  spark_max: 'REV Robotics',
  neo: 'REV Robotics',
  neo_550: 'REV Robotics',
  spark_flex: 'REV Robotics',
  neo_vortex: 'REV Robotics',
  cancoder: 'CTR Electronics',
  through_bore_encoder: 'REV Robotics',
  pigeon2: 'CTR Electronics',
  can_terminator: 'REV Robotics',
}

export const vendorOf = (deviceId: string): string => VENDORS[deviceId] ?? (deviceId.startsWith('wago') ? 'WAGO' : '')
