// Build guide: turns a project into ordered, short Turkish assembly steps with what to do at each wire end.
// Strip lengths and terminal facts (every number below comes from a vendor page, none is estimated):
//   REV PDH wiring + specs   https://docs.revrobotics.com/ion-control/pdh/gs/wiring  (high-current ~0.5" 12 mm, low-current and CAN ~0.35" 8 mm, battery input ~0.75" 20 mm)
//                            https://docs.revrobotics.com/ion-control/pdh/specs
//   REV MPM specs            https://docs.revrobotics.com/ion-control/mpm/specs  (input 0.5" typ, output latching 0.33" typ)
//   WAGO 221 product pages  https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-412
//                            (221-412/413/415 and 221-2411: strip 11 mm, 0.2-4 mm2; 221-612/613: strip 12-14 mm, 0.5-6 mm2; WAGO lists no AWG)
//   CTRE VRM User's Guide    https://web.archive.org/web/20240907055558/https://store.ctr-electronics.com/content/user-manual/VRM%20User%27s%20Guide.pdf
//                            (CTRE's own guide, archived: Weidmuller, 24-16 AWG, strip ~0.375")
//   CTRE Pigeon 2.0 / CANCoder / CANivore  v6.docs.ctr-electronics.com hardware pages and the archived CTRE user guides (see GUIDE_SOURCES)
//   REV SPARK MAX / SPARK Flex / NEO / NEO 550 / NEO Vortex / Through Bore Encoder / CAN terminator  docs.revrobotics.com pages (see GUIDE_SOURCES)
//   Brainboxes SW-005        https://www.brainboxes.com/files/catalog/product/SW/SW-005/documents/SW-005-datasheet.pdf (3-way 5.08 mm screw terminal, #26-#16 AWG, no strip length)
//   CTRE CANrange / Talon FXS user guides (ctre.download): Weidmuller push-in, strip at most 3/8 in; ring terminals
//   REV sensor cables (docs.revrobotics.com), Grapple LaserCAN pads, roboRIO I2C/PWM headers (NI user manual)
//   Anderson SB50 datasheet  https://www.andersonpower.com/en-in/resource-center/sb50-datasheet/ (wire contacts 16-6 AWG, no strip length)
//   Limelight 4              https://docs.limelightvision.io/docs/docs-limelight/getting-started/limelight-4 (Weidmuller input, 18-20 AWG, no strip length)
//   Vivid-Hosting VH-109     https://frc-radio.vivid-hosting.net/overview/wiring-your-radio (12V Weidmuller input; gauge and strip length not published)
//   WPILib robot wiring      https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html
//                            (roboRIO power 5/16" 8 mm, roboRIO CAN 5/16" 8 mm, SPARK MAX power 1/2" 12 mm, breaker studs 7/16" wrench)
//   WCP Kraken X60 wiring    https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity
//   Limelight Systemcore    https://downloads.limelightvision.io/documents/systemcore_motioncore_cable_specifications.pdf (Micro-Fit+ and Molex SL ready-made leads)
//   Redux Zinc-V             https://reduxroboticsdocs.pages.dev/zinc-v/getting-started (Weidmuller input, 5V/GND solder pads, no strip length)
//   PhotonVision wiring      https://docs.photonvision.org/en/latest/docs/quick-start/wiring.html (coprocessor power pins, 18-20 AWG)
//   NVIDIA Orin Nano carrier https://developer.nvidia.com/downloads/assets/embedded/secure/jetson/orin_nano/docs/jetson_orin_nano_devkit_carrier_board_specification_sp.pdf
//   FRC 2026 manual R622     https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm
// Where no source gives a strip length the row has no `stripMm` and the guide says nothing about it; never add a number
// without a page behind it.
import { portLabel } from './wireInfo'
import { AIR_ROLES, catalog, shortOf } from './catalog'
import type { DeviceDef, PortDef } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { canPairs, controllerName } from './engine/rules/can'
import { minAwgFor } from './engine/rules/power'
import type { PortRef, Project, ProjectNode, Wire } from './project'
import { formatLength } from './units'
import type { LengthUnit } from './units'
import { DEFAULT_SOLENOID_VOLTS, nodesInZone } from './project'
import { wireColorName } from './wire'
import { translator } from './i18n'
import type { Lang, Tr } from './i18n'

export interface GuideSource { id: string; title: string; en: string; url: string }
export const GUIDE_SOURCES: GuideSource[] = [
  { id: 'rev-pdh-wiring', title: 'REV PDH: kablolama (WAGO kol/düğme soyma uzunlukları)', en: 'REV PDH: wiring (WAGO lever/button strip lengths)', url: 'https://docs.revrobotics.com/ion-control/pdh/gs/wiring' },
  { id: 'ctre-pdp2', title: 'CTRE PDP 2.0 kullanım kılavuzu (kollu WAGO, 3/8 in soyma; M6 giriş cıvatası en çok 2,5 Nm)', en: 'CTRE PDP 2.0 user guide (lever WAGO, strip 3/8 in; M6 input bolt 2.5 Nm at most)', url: 'https://ctre.download/files/user-manual/PDP%202.0%20User\'s%20Guide.pdf' },
  { id: 'thrifty-powerhub', title: 'Thrifty PowerHub ürün sayfası (kollu WAGO 2606 çıkışlar, M6 giriş vidaları)', en: 'Thrifty PowerHub product page (WAGO 2606 lever outputs, M6 input screws)', url: 'https://www.thethriftybot.com/products/thrifty-powerhub' },
  { id: 'rev-mpm-specs', title: 'REV MPM: teknik özellikler', en: 'REV MPM: specifications', url: 'https://docs.revrobotics.com/ion-control/mpm/specs' },
  { id: 'wago-221-4', title: 'WAGO 221-412 ürün sayfası (soyma 11 mm)', en: 'WAGO 221-412 product page (strip 11 mm)', url: 'https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-412' },
  { id: 'wago-221-2411', title: 'WAGO 221-2411 ürün sayfası (soyma 11 mm)', en: 'WAGO 221-2411 product page (strip 11 mm)', url: 'https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-2411' },
  { id: 'wago-221-6', title: 'WAGO 221-612 ürün sayfası (soyma 12-14 mm)', en: 'WAGO 221-612 product page (strip 12-14 mm)', url: 'https://www.wago.com/global/installation-terminal-blocks-and-connectors/splicing-connector-with-levers/p/221-612' },
  { id: 'wpilib-wiring', title: 'WPILib: FRC robot kablolamasına giriş (roboRIO güç ve CAN soyma uzunlukları, ana şalter)', en: 'WPILib: intro to FRC robot wiring (roboRIO power and CAN strip lengths, main breaker)', url: 'https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-1/intro-to-frc-robot-wiring.html' },
  { id: 'ctre-vrm', title: 'CTRE VRM kullanım kılavuzu (Weidmüller, 24-16 AWG, soyma ~3/8 in; CTRE sayfası kapalı, arşiv kopyası)', en: 'CTRE VRM user guide (Weidmüller, 24-16 AWG, strip ~3/8 in; CTRE page is down, archived copy)', url: 'https://web.archive.org/web/20240907055558/https://store.ctr-electronics.com/content/user-manual/VRM%20User%27s%20Guide.pdf' },
  { id: 'ctre-pigeon2', title: 'CTRE Pigeon 2.0 kullanım kılavuzu (hazır uçlar, 3 pinli 0,1 in CAN konnektörü; arşiv kopyası)', en: 'CTRE Pigeon 2.0 user guide (pre-attached leads, 3-pin 0.1 in CAN connector; archived copy)', url: 'https://web.archive.org/web/20221117171222/https://store.ctr-electronics.com/content/user-manual/Pigeon2%20User\'s%20Guide.pdf' },
  { id: 'studica-navx2', title: 'navX2-MXP kullanım kılavuzu (roboRIO MXP portu, uzatma kablosu, USB)', en: 'navX2-MXP user guide (roboRIO MXP port, extension cable, USB)', url: 'https://www.studica.com/images/uploaded/Resources/SR-navx2-mxp_robotics_navigation_sensor_user_guide-9.pdf' },
  { id: 'studica-navx3', title: 'Studica navX3: kablolama (kollu WAGO terminaller)', en: 'Studica navX3: wiring (WAGO lever terminals)', url: 'https://learn.studica.com/docs/frc/navx3/wiring/' },
  { id: 'rev-tbe', title: 'REV Through Bore Encoder: JST-PH 6 pin ve kutudaki kablolar', en: 'REV Through Bore Encoder: 6-pin JST-PH and the cables in the box', url: 'https://docs.revrobotics.com/rev-crossover-products/sensors/tbe/application-examples' },
  { id: 'rev-spark-flex-control', title: 'REV SPARK Flex: kontrol bağlantıları (26 AWG, 1x3 0,1 in konnektör)', en: 'REV SPARK Flex: control connections (26 AWG, 1x3 0.1 in connector)', url: 'https://docs.revrobotics.com/brushless/spark-flex/spark-flex-feature-description/control-connections' },
  { id: 'rev-spark-lite', title: 'REV SPARK Lite ürün sayfası (4 pinli JST-PH CAN kablosu kutuda)', en: 'REV SPARK Lite product page (4-pin JST-PH CAN cable in the box)', url: 'https://www.revrobotics.com/rev-11-3350/' },
  { id: 'rev-neo-vortex', title: 'REV NEO Vortex: motor kablosu yok, SPARK Flex\'e yuvalanır', en: 'REV NEO Vortex: no motor wires, docks into the SPARK Flex', url: 'https://docs.revrobotics.com/brushless/neo/vortex' },
  { id: 'rev-can-terminator', title: 'REV CAN sonlandırıcı paketi (22 AWG, 3 pinli Dupont uç)', en: 'REV CAN terminator pack (22 AWG, 3-pin Dupont end)', url: 'https://docs.revrobotics.com/ion-control/accessories/can-terminator-pack' },
  { id: 'brainboxes-sw005', title: 'Brainboxes SW-005 veri sayfası (3 yollu vidalı terminal, #26-#16 AWG)', en: 'Brainboxes SW-005 datasheet (3-way screw terminal, #26-#16 AWG)', url: 'https://www.brainboxes.com/files/catalog/product/SW/SW-005/documents/SW-005-datasheet.pdf' },
  { id: 'anderson-sb50', title: 'Anderson Power SB50 veri sayfası (kontaklar 16-6 AWG)', en: 'Anderson Power SB50 datasheet (contacts 16-6 AWG)', url: 'https://www.andersonpower.com/en-in/resource-center/sb50-datasheet/' },
  { id: 'wpilib-dio', title: 'WPILib: roboRIO DIO (her port S, V, GND olmak üzere 3 pin)', en: 'WPILib: roboRIO DIO (each port has 3 pins: S, V, GND)', url: 'https://docs.wpilib.org/en/stable/docs/hardware/sensors/digital-inputs-hardware.html' },
  { id: 'limelight-cables', title: 'Limelight Systemcore kablo belgesi (güç: Micro-Fit+, 20 AWG; CAN, RSL ve Smart I/O: Molex SL, 22 AWG)', en: 'Limelight Systemcore cable specifications (power: Micro-Fit+, 20 AWG; CAN, RSL and Smart I/O: Molex SL, 22 AWG)', url: 'https://downloads.limelightvision.io/documents/systemcore_motioncore_cable_specifications.pdf' },
  { id: 'wcp-kraken', title: 'WCP Kraken X60 kablolama (vida ölçüleri, 10 AWG güç kabloları)', en: 'WCP Kraken X60 wiring (screw sizes, 10 AWG power leads)', url: 'https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-+-talonfx/overview-and-features/wiring-and-modularity' },
  { id: 'ctre-canrange', title: 'CTRE CANrange kullanım kılavuzu (Weidmüller, 14-24 AWG, en çok 3/8 in soyma)', en: 'CTRE CANrange user guide (Weidmuller, 14-24 AWG, strip at most 3/8 in)', url: 'https://ctre.download/files/user-manual/CANrange%20User\'s%20Guide.pdf' },
  { id: 'ctre-talon-fxs', title: 'CTRE Talon FXS kullanım kılavuzu (halka terminaller, 6 pinli JST)', en: 'CTRE Talon FXS user guide (ring terminals, 6-pin JST)', url: 'https://ctre.download/files/user-manual/Talon%20FXS%20User\'s%20Guide.pdf' },
  { id: 'grapple-lasercan', title: 'Grapple LaserCAN: başlangıç (güç ve CAN pedleri)', en: 'Grapple LaserCAN: getting started (power and CAN pads)', url: 'https://raw.githubusercontent.com/GrappleRobotics/LaserCAN/master/docs/getting-started.md' },
  { id: 'rev-jst-ph', title: 'REV sensör kablosu: 4 pinli JST PH', en: 'REV sensor cable: 4-pin JST PH', url: 'https://docs.revrobotics.com/duo-control/sensors/digital' },
  { id: 'ni-pinouts', title: 'NI roboRIO 2.0: port pinleri (I2C, PWM)', en: 'NI roboRIO 2.0: port pinouts (I2C, PWM)', url: 'https://www.ni.com/docs/en-US/bundle/roborio-20-umanual/page/pinouts.html' },
  { id: 'wpilib-practices', title: 'WPILib: kablolama en iyi uygulamalar (bağlantıları çekerek kontrol)', en: 'WPILib: wiring best practices (tug-test every connection)', url: 'https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-best-practices.html' },
  { id: 'redux-zinc-v', title: 'Redux Zinc-V: başlangıç (Weidmüller giriş, 5V ve GND pedleri)', en: 'Redux Zinc-V: getting started (Weidmuller input, 5V and GND pads)', url: 'https://reduxroboticsdocs.pages.dev/zinc-v/getting-started' },
  { id: 'photonvision-wiring', title: 'PhotonVision: kablolama (koprosesör güç pinleri, 18-20 AWG)', en: 'PhotonVision: wiring (coprocessor power pins, 18-20 AWG)', url: 'https://docs.photonvision.org/en/latest/docs/quick-start/wiring.html' },
  { id: 'nvidia-orin-nano', title: 'NVIDIA Jetson Orin Nano taşıyıcı kart belgesi (5,5×2,5 mm barrel, orta uç +)', en: 'NVIDIA Jetson Orin Nano carrier board specification (5.5×2.5 mm barrel, centre positive)', url: 'https://developer.nvidia.com/downloads/assets/embedded/secure/jetson/orin_nano/docs/jetson_orin_nano_devkit_carrier_board_specification_sp.pdf' },
  { id: 'ctre-pcm', title: 'CTRE PCM kullanım kılavuzu (Weidmüller, 16-24 AWG, soyma ~3/8 in; kopya)', en: 'CTRE PCM user guide (Weidmuller, 16-24 AWG, strip ~3/8 in; hosted copy)', url: 'https://wiki.penfieldrobotics.com/wiki/images/2/28/PCM-Users-Guide.pdf' },
  { id: 'rev-ph-specs', title: 'REV Pneumatic Hub: teknik özellikler (kablo aralıkları, soyma uzunlukları)', en: 'REV Pneumatic Hub: specifications (wire ranges, strip lengths)', url: 'https://docs.revrobotics.com/ion-control/ph/specs' },
  { id: 'wpilib-pneumatics', title: 'WPILib: pnömatik kablolama (PCM; basınç şalterinde halka ya da çatal pabuç)', en: 'WPILib: wiring pneumatics (PCM; ring or spade terminals on the pressure switch)', url: 'https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/wiring-pneumatics-pcm.html' },
  { id: 'rev-pressure-sensor', title: 'REV analog basınç sensörü (3 pinli PWM tipi konnektör)', en: 'REV analog pressure sensor (3-pin PWM-style connector)', url: 'https://www.revrobotics.com/rev-11-1107/' },
  { id: 'rev-servo-hub', title: 'REV Servo Hub (WAGO terminaller, 3 telli servo fişi)', en: 'REV Servo Hub (WAGO terminals, 3-wire servo connector)', url: 'https://docs.revrobotics.com/rev-crossover-products/servo/servo-hub' },
  { id: 'rev-spm', title: 'REV Servo Power Module (vidalı güç girişi, 3 telli servo fişi)', en: 'REV Servo Power Module (screw power input, 3-wire servo connector)', url: 'https://docs.revrobotics.com/rev-crossover-products/servo/spm' },
  { id: 'gobilda-injector', title: 'goBILDA 6V Servo Power Injector (XT30 güç girişi, 3 pinli servo fişi)', en: 'goBILDA 6V Servo Power Injector (XT30 power input, 3-pin servo connector)', url: 'https://www.gobilda.com/6v-servo-power-injector-6-channel-8-15v-input/' },
  { id: 'frc-manual-radio', title: 'FRC 2026 oyun kılavuzu, R616/R617/R703 (radyo gücü ve pasif PoE enjektörü)', en: 'FRC 2026 Game Manual, R616/R617/R703 (radio power and passive PoE injector)', url: 'https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm' },
  { id: 'vivid-radio', title: 'Vivid-Hosting VH-109: radyonun kablolanması (RIO portunda pasif PoE)', en: 'Vivid-Hosting VH-109: wiring your radio (passive PoE on the RIO port)', url: 'https://frc-radio.vivid-hosting.net/overview/wiring-your-radio' },
  { id: 'frc-manual', title: 'FRC 2026 oyun kılavuzu, R622 (sigorta değerine göre en ince kablo)', en: 'FRC 2026 Game Manual, R622 (thinnest wire per fuse rating)', url: 'https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm' },
]

export interface GuideEnd {
  /** "Parça Pin", with the full printed pin label. */
  label: string
  /** The part and pin this end sits on (the canvas rings it). */
  ref?: PortRef
  /** Kind of part the end sits on ("REV PDH", "Kraken X60"), for "<part> ucu". */
  part: string
  stripMm?: number
  /** The source's own inch figure for the strip length, when it gives one. */
  stripIn?: number
  /** One short thing to do at this end ("kolu kaldır-tak"). */
  act?: string
  /** GUIDE_SOURCES id of the strip length or the action. */
  src?: string
}

export interface GuideWire {
  color: string
  colorName: string
  awg: number
  /** Ready-made Ethernet, USB, MXP extension or motor sensor cable: colour and gauge do not apply. */
  cable?: 'ethernet' | 'usb' | 'mxp' | 'sensor'
  from: GuideEnd
  to: GuideEnd
}

export interface GuideItem {
  id: string
  text: string
  wireId?: string
  wire?: GuideWire
  /** Names of the zones (subsystems) holding the part, or either end part of a wire; absent when none. */
  zones?: string[]
  /** The parts a text item is about (a wire item uses its wire's end parts). */
  nodeIds?: string[]
}

export interface GuideStep {
  id: string
  title: string
  intro?: string
  items: GuideItem[]
  nodeIds: string[]
  wireIds: string[]
}

interface Fact { stripMm?: number; stripIn?: number; act?: string; src?: string }
interface Row extends Omit<Fact, 'act'> { dev: RegExp; port?: RegExp; act?: Text }

type Text = [tr: string, en: string]
const LEVER: Text = ['kolu kaldır-tak', 'lift the lever, insert']
const PUSH: Text = ['düğmeye bas-tak', 'press the button, insert']
const RING: Text = ['halka terminal, vidayı sık', 'ring terminal, tighten the screw']
const PLUG: Text = ['fişi tak', 'plug it in']

/**
 * First matching row wins: device id + port id pattern -> strip length and the one thing to do there. An end with no
 * row (a ready-made cable, leads fixed to the part, nothing published) gets no line at all.
 */
const FACTS: Row[] = [
  { dev: /^pdh$/, port: /^ch(0\d|1\d)_/, stripMm: 12, stripIn: 0.5, act: LEVER, src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^(ch2\d_|can_)/, stripMm: 8, stripIn: 0.35, act: PUSH, src: 'rev-pdh-wiring' },
  { dev: /^pdh$/, port: /^main_/, stripMm: 20, stripIn: 0.75, act: LEVER, src: 'rev-pdh-wiring' },
  { dev: /^pdp2$/, port: /^ch/, stripMm: 9.5, stripIn: 0.375, act: LEVER, src: 'ctre-pdp2' },
  { dev: /^pdp2$/, port: /^main_/, act: ['halka terminal, M6 cıvatayı sık (en çok 2,5 Nm)', 'ring terminal, tighten the M6 bolt (2.5 Nm at most)'], src: 'ctre-pdp2' },
  { dev: /^thrifty_powerhub$/, port: /^ch/, act: LEVER, src: 'thrifty-powerhub' },
  { dev: /^thrifty_powerhub$/, port: /^main_/, act: ['halka terminal, M6 vidayı sık', 'ring terminal, tighten the M6 screw'], src: 'thrifty-powerhub' },
  { dev: /^mpm$/, port: /^(pos|neg)$/, stripMm: 12, stripIn: 0.5, src: 'rev-mpm-specs' },
  { dev: /^mpm$/, stripMm: 8, stripIn: 0.33, act: LEVER, src: 'rev-mpm-specs' },
  { dev: /^wago_221_6/, stripMm: 12, act: LEVER, src: 'wago-221-6' },
  { dev: /^wago_221_2411$/, stripMm: 11, act: LEVER, src: 'wago-221-2411' },
  { dev: /^wago/, stripMm: 11, act: LEVER, src: 'wago-221-4' },
  { dev: /^vrm$/, stripMm: 9.5, stripIn: 0.375, act: PUSH, src: 'ctre-vrm' },
  { dev: /^roborio$/, port: /^(pos|neg)$/, stripMm: 8, stripIn: 0.31, act: ['V = +, C = −; vidayı sık', 'V = +, C = −; tighten the screw'], src: 'wpilib-wiring' },
  { dev: /^roborio$/, port: /^can_/, stripMm: 8, stripIn: 0.31, act: PUSH, src: 'wpilib-wiring' },
  { dev: /^roborio$/, port: /^dio/, act: ['3 pinli fişi tak', 'plug in the 3-pin connector'], src: 'wpilib-dio' },
  { dev: /^roborio$/, port: /^pwm/, act: ['3 pinli PWM fişini tak', 'plug in the 3-pin PWM connector'], src: 'ni-pinouts' },
  { dev: /^roborio$/, port: /^i2c/, act: ['4 pinli I2C fişini tak', 'plug in the 4-pin I2C connector'], src: 'ni-pinouts' },
  { dev: /^systemcore$/, port: /^(pos|neg)$/, act: ['Micro-Fit+ güç kablosunu tak', 'plug in the Micro-Fit+ power cable'], src: 'limelight-cables' },
  { dev: /^systemcore$/, port: /^(can_|rsl_|io|i2c)/, act: ['Molex SL fişi tak', 'plug in the Molex SL connector'], src: 'limelight-cables' },
  { dev: /^poe_injector$/, port: /^(pos|neg)$/, act: ['PD kanalının terminaline tak', 'insert into the PD channel terminal'], src: 'frc-manual-radio' },
  { dev: /^poe_injector$/, port: /^data$/, act: ['kontrolcünün Ethernet kablosunu sokete tak', 'plug the controller’s Ethernet cable into the socket'], src: 'frc-manual-radio' },
  { dev: /^poe_injector$/, port: /^poe$/, act: ['fişi yalnız radyonun RIO portuna tak', 'plug only into the radio RIO port'], src: 'vivid-radio' },
  { dev: /^orange_pi_5$/, port: /^(pos|neg)$/, act: ['güç pinine lehimle ya da konnektörle tak', 'solder to the power pin or use a connector'], src: 'photonvision-wiring' },
  { dev: /^network_switch$/, port: /^(pos|neg)$/, act: ['vidayı sık', 'tighten the screw'], src: 'brainboxes-sw005' },
  { dev: /^kraken_/, act: RING, src: 'wcp-kraken' },
  { dev: /^spark_max$/, port: /^can_/, act: PLUG, src: 'wpilib-wiring' },
  { dev: /^spark_lite$/, port: /^can_/, act: PLUG, src: 'rev-spark-lite' },
  { dev: /^spark_flex$/, port: /^can_/, act: PLUG, src: 'rev-spark-flex-control' },
  { dev: /^spark_flex$/, port: /^[abc]$/, act: ['Vortex\'e yuvala', 'dock into the Vortex'], src: 'rev-neo-vortex' },
  { dev: /^battery$/, act: ['SB50 kontağını krimple', 'crimp the SB50 contact'], src: 'anderson-sb50' },
  { dev: /^main_breaker$/, act: ['halka terminal, somunu sık', 'ring terminal, tighten the nut'], src: 'wpilib-wiring' },
  { dev: /^can_terminator$/, act: PLUG, src: 'rev-can-terminator' },
  { dev: /^neo_vortex$/, act: ['SPARK Flex\'e yuvala', 'dock into the SPARK Flex'], src: 'rev-neo-vortex' },
  { dev: /^through_bore_encoder$/, act: ['JST-PH fişi tak', 'plug in the JST-PH connector'], src: 'rev-tbe' },
  { dev: /^pigeon2$/, port: /^can_/, act: PLUG, src: 'ctre-pigeon2' },
  { dev: /^navx2$/, port: /^mxp$/, act: ['MXP uzatma kablosunu tak', 'plug in the MXP extension cable'], src: 'studica-navx2' },
  { dev: /^navx3$/, act: LEVER, src: 'studica-navx3' },
  { dev: /^canrange$/, stripMm: 9.5, stripIn: 0.375, act: ['Weidmüller terminale it-tak', 'push into the Weidmuller terminal'], src: 'ctre-canrange' },
  { dev: /^lasercan$/, act: ['pede lehimle', 'solder to the pad'], src: 'grapple-lasercan' },
  { dev: /^talon_fxs$/, port: /^jst$/, act: ['6 pinli JST fişi tak', 'plug in the 6-pin JST connector'], src: 'ctre-talon-fxs' },
  { dev: /^talon_fxs$/, act: RING, src: 'ctre-talon-fxs' },
  { dev: /^minion$/, port: /^jst$/, act: ['6 pinli JST fişi tak', 'plug in the 6-pin JST connector'], src: 'ctre-talon-fxs' },
  { dev: /^zinc_v$/, port: /^(pos|neg)$/, act: ['Weidmüller terminale tak', 'insert into the Weidmuller terminal'], src: 'redux-zinc-v' },
  { dev: /^zinc_v$/, act: ['pede lehimle', 'solder to the pad'], src: 'redux-zinc-v' },
  { dev: /^raspberry_pi_5$/, port: /^(pos|neg)$/, act: ['güç pinine lehimle ya da konnektörle tak', 'solder to the power pin or use a connector'], src: 'photonvision-wiring' },
  { dev: /^jetson_orin_nano$/, port: /^(pos|neg)$/, act: ['barrel fişi tak (orta uç +)', 'plug in the barrel plug (centre +)'], src: 'nvidia-orin-nano' },
  { dev: /^pcm$/, stripMm: 9.5, stripIn: 0.375, act: ['Weidmüller terminale it-tak', 'push into the Weidmuller terminal'], src: 'ctre-pcm' },
  { dev: /^ph$/, port: /^(sol|psw)/, stripMm: 9, stripIn: 0.35, act: PUSH, src: 'rev-ph-specs' },
  { dev: /^ph$/, port: /^analog/, act: ['3 pinli fişi tak', 'plug in the 3-pin connector'], src: 'rev-ph-specs' },
  { dev: /^ph$/, stripMm: 8, stripIn: 0.33, act: LEVER, src: 'rev-ph-specs' },
  { dev: /^pressure_switch$/, act: ['halka ya da çatal pabuç, vidayı sık', 'ring or spade terminal, tighten the screw'], src: 'wpilib-pneumatics' },
  { dev: /^rev_pressure_sensor$/, act: ['3 pinli fişi tak', 'plug in the 3-pin connector'], src: 'rev-pressure-sensor' },
  { dev: /^servo_hub$/, port: /^servo/, act: ['3 pinli servo fişini tak', 'plug in the 3-pin servo connector'], src: 'rev-servo-hub' },
  { dev: /^servo_hub$/, stripMm: 8, stripIn: 0.33, act: LEVER, src: 'rev-servo-hub' },
  { dev: /^servo_power_module$/, port: /^(pos|neg)$/, act: ['halka ya da çatal pabuç, vidayı sık', 'ring or fork terminal, tighten the screw'], src: 'rev-spm' },
  { dev: /^servo_injector$/, port: /^(pos|neg)$/, act: ['XT30 fişi tak', 'plug in the XT30 connector'], src: 'gobilda-injector' },
  { dev: /^servo_injector$/, act: ['3 pinli servo fişini tak', 'plug in the 3-pin servo connector'], src: 'gobilda-injector' },
  { dev: /^servo_power_module$/, act: ['3 pinli servo fişini tak', 'plug in the 3-pin servo connector'], src: 'rev-spm' },
  { dev: /^(rev_magnetic_limit|rev_color_v3)$/, act: ['JST PH fişi tak', 'plug in the JST PH connector'], src: 'rev-jst-ph' },
]

/** Strip length and action for one pin; empty when no source gives anything to do there. */
export function terminalFact(deviceId: string, portId: string, lang: Lang = 'tr'): Fact {
  const row = FACTS.find(r => r.dev.test(deviceId) && (!r.port || r.port.test(portId)))
  if (!row) return {}
  const { dev: _d, port: _p, act, ...fact } = row
  return act ? { ...fact, act: translator(lang)(...act) } : fact
}

const channelNo = (g: string, L: Tr) => {
  const n = Number(g.replace(/\D/g, ''))
  return L(`${n}. kanal`, `channel ${n}`)
}
// VRM output groups in the order the guide lists them.
const VRM_ORDER = ['out_12v_2a', 'out_12v_500ma', 'out_5v_2a', 'out_5v_500ma']
// Which end of a wire comes first when no power source or bus order says so (battery -> breaker -> PD -> ... -> loads).
const ROLE_RANK: Partial<Record<NonNullable<DeviceDef['role']>, number>> = {
  battery: 0, main_breaker: 1, pd: 2, sub_pd: 3, regulator: 3, converter: 3, controller: 4, poe_injector: 4.5, radio: 5, motor_controller: 6, pneumatics: 6, servo_power: 6, motor: 7,
  compressor: 7, solenoid: 7, pressure_switch: 7, pressure_sensor: 7, servo: 7,
}

export function buildGuide(p: Project, lang: Lang = 'tr'): GuideStep[] {
  const L = translator(lang)
  if (!p.nodes.length) {
    return [{ id: 'empty', title: L('Önce parçaları yerleştir', 'Place the parts first'), intro: L('Parçaları yerleştirip kabloları çiz; rehber onlardan kendiliğinden oluşur.', 'Place the parts and draw the wires; the guide builds itself from them.'), items: [], nodeIds: [], wireIds: [] }]
  }
  const node = (id: string) => p.nodes.find(n => n.id === id)
  const def = (id: string): DeviceDef | undefined => catalog[node(id)?.device ?? '']
  const port = (r: PortRef): PortDef | undefined => def(r[0])?.ports.find(x => x.id === r[1])
  const roleOf = (r: PortRef | string) => def(typeof r === 'string' ? r : r[0])?.role

  // Part names: label, else the short catalog name; equal names get a number so two unlabelled SPARK MAXes stay apart.
  const base = new Map(p.nodes.map(n => [n.id, n.label ?? shortOf(catalog[n.device]) ?? n.id]))
  const taken = new Map<string, number>(), total = new Map<string, number>()
  for (const v of base.values()) total.set(v, (total.get(v) ?? 0) + 1)
  const names = new Map(p.nodes.map((n) => {
    const b = base.get(n.id)!
    if ((total.get(b) ?? 0) < 2) return [n.id, b]
    taken.set(b, (taken.get(b) ?? 0) + 1)
    return [n.id, `${b} ${taken.get(b)}`]
  }))
  const nameOf = (id: string) => names.get(id) ?? id
  /** Pin text as a person finds it on the part: "0. kanal +" for a PDH or MPM channel, "CAN H", "2. giriş" on a splice. */
  const pinOf = (r: PortRef): string => {
    const d = def(r[0]), pt = port(r)
    if (!d || !pt) return r[1]
    const sign = pt.kind === 'power_pos' ? '+' : '−'
    if ((d.role === 'pd' || d.role === 'sub_pd') && pt.group && /^ch\d+$/.test(pt.group)) return `${channelNo(pt.group, L)} ${sign}`
    if (d.role === 'pd' && /^main_/.test(pt.id)) return L(`akü girişi ${sign}`, `battery input ${sign}`)
    if ((d.role === 'pd' || d.role === 'terminator') && (pt.kind === 'can_h' || pt.kind === 'can_l')) return `CAN ${pt.kind === 'can_h' ? 'H' : 'L'}`
    if (d.role === 'junction' && /^\d+$/.test(pt.label)) return L(`${pt.label}. giriş`, `port ${pt.label}`)
    return portLabel(pt.label, lang)
  }
  const ctl = controllerName(p)
  const portName = (r: PortRef) => `${nameOf(r[0])} ${pinOf(r)}`

  const zoneNames = new Map<string, string[]>()
  for (const z of p.zones ?? []) for (const id of nodesInZone(p, z.id)) zoneNames.set(id, [...zoneNames.get(id) ?? [], z.name])
  const zonesOf = (...ids: string[]) => {
    const found = [...new Set(ids.flatMap(id => zoneNames.get(id) ?? []))]
    return found.length ? found : undefined
  }
  const nets = buildNets(p)
  const feeds = traceFeeds(p, nets)
  const feedOf = (w: Wire) => feeds.find(f => f.wireIds.includes(w.id))
  const netKinds = (w: Wire) => new Set([...nets.ports(nets.of(w.from)), ...nets.ports(nets.of(w.to))].map(r => port(r)?.kind))

  const end = (r: PortRef): GuideEnd => {
    const d = def(r[0])!
    const part = d.role === 'junction' ? 'WAGO' : d.abbr ?? d.shortName ?? d.name.replace(/\s*\(.*\)$/, '')
    return { label: portName(r), ref: r, part, ...terminalFact(d.id, r[1], lang) }
  }

  // Wires whose two ends are listed the other way round (source first, bus order first).
  const flipped = new Set<string>()
  // Hops from the source of each feed along its own wires: the end nearer the source comes first.
  const hops = new Map<string, Map<string, number>>()
  for (const f of feeds) {
    const dist = new Map([[f.sourceNodeId, 0]])
    for (let grew = true; grew;) {
      grew = false
      for (const w of p.wires.filter(x => f.wireIds.includes(x.id))) {
        const [a, b] = [dist.get(w.from[0]), dist.get(w.to[0])]
        if (a !== undefined && b === undefined) { dist.set(w.to[0], a + 1); grew = true } else if (b !== undefined && a === undefined) { dist.set(w.from[0], b + 1); grew = true }
      }
    }
    for (const id of f.wireIds) hops.set(id, dist)
  }
  for (const w of p.wires) {
    const d = hops.get(w.id)
    const rank = (r: PortRef) => d?.get(r[0]) ?? ROLE_RANK[roleOf(r) ?? 'junction'] ?? 9
    if (rank(w.to) < rank(w.from)) flipped.add(w.id)
  }

  const cableOf = (w: Wire): GuideWire['cable'] =>
    [w.from, w.to].some(r => /^usb\d*$/.test(r[1])) ? 'usb' : [w.from, w.to].some(r => r[1] === 'mxp') ? 'mxp' : [w.from, w.to].some(r => r[1] === 'jst') ? 'sensor' : [w.from, w.to].some(r => port(r)?.kind === 'ethernet') ? 'ethernet' : undefined
  const wireItem = (stepId: string, w: Wire): GuideItem => {
    const colorName = wireColorName(w.color, lang)
    const [a, b] = flipped.has(w.id) ? [w.to, w.from] : [w.from, w.to]
    const from = end(a), to = end(b)
    return {
      id: `${stepId}:${w.id}`,
      wireId: w.id,
      text: `${from.label} → ${to.label}`,
      wire: { color: w.color, colorName, awg: w.awg, cable: cableOf(w), from, to },
      zones: zonesOf(w.from[0], w.to[0]),
    }
  }
  const ofRole = (role: NonNullable<DeviceDef['role']>) => p.nodes.filter(n => roleOf(n.id) === role).map(n => n.id)
  const textItem = (stepId: string, key: string, text: string, ...ids: string[]): GuideItem => ({ id: `${stepId}:${key}`, text, zones: zonesOf(...ids), nodeIds: ids.length ? ids : undefined })

  // Each wire lands in exactly one step, first matching rule wins.
  const isMain = (w: Wire) => [w.from, w.to].some(r => roleOf(r) === 'battery' || roleOf(r) === 'main_breaker' || (roleOf(r) === 'pd' && /^main_/.test(r[1])))
  const stepOfWire = (w: Wire): string => {
    if (isMain(w)) return 'main'
    if ([w.from, w.to].some(r => node(r[0])?.device === 'led_strip')) return 'leds'
    if ([w.from, w.to].some(r => roleOf(r) === 'pneumatics' ? /^(comp|psw|sol|analog)/.test(r[1]) : AIR_ROLES.includes(roleOf(r)))) return 'pneumatics'
    if ([w.from, w.to].some(r => roleOf(r) === 'servo' || (roleOf(r) === 'servo_power' && /^(servo|in)\d/.test(r[1])))) return 'servos'
    if (cableOf(w) === 'sensor') return 'motors'
    const kinds = netKinds(w)
    if (kinds.has('motor_phase')) return 'motors'
    if (kinds.has('can_h') || kinds.has('can_l')) return 'can'
    if (cableOf(w)) return 'net'
    const f = feedOf(w)
    if (f) {
      const src = def(f.sourceNodeId)?.role
      if (src === 'regulator' || src === 'sub_pd' || src === 'converter') return 'regulators'
      return f.loadNodeIds.some(id => ['controller', 'radio', 'poe_injector'].includes(def(id)?.role ?? '')) ? 'rio' : 'branches'
    }
    if ([w.from, w.to].some(r => roleOf(r) === 'rsl')) return 'rio'
    if ([w.from, w.to].some(r => ['pd', 'sub_pd', 'regulator', 'converter'].includes(roleOf(r) ?? ''))) return 'branches'
    return 'io'
  }
  const byStep = new Map<string, Wire[]>()
  for (const w of p.wires) byStep.set(stepOfWire(w), [...(byStep.get(stepOfWire(w)) ?? []), w])

  // Power wires: channel by channel, then load by load, positive before negative, nearest the source first.
  const powerKey = (w: Wire): number[] => {
    const f = feedOf(w)
    if (!f) return [1000, /rsl_s/.test(w.from[1] + w.to[1]) ? 0 : /rsl_gnd/.test(w.from[1] + w.to[1]) ? 1 : 2, 0, 0]
    const d = hops.get(w.id)!
    const [near, far] = (d.get(w.from[0]) ?? 0) <= (d.get(w.to[0]) ?? 0) ? [w.from[0], w.to[0]] : [w.to[0], w.from[0]]
    const group = /^ch\d+$/.test(f.slot.group) ? Number(f.slot.group.slice(2)) : VRM_ORDER.indexOf(f.slot.group)
    // The load behind the far end, looking through splices.
    const seen = new Set([f.sourceNodeId, near, far])
    const todo = [far]
    let load = Infinity
    for (let cur = todo.pop(); cur !== undefined; cur = todo.pop()) {
      if (f.loadNodeIds.includes(cur)) load = Math.min(load, p.nodes.findIndex(n => n.id === cur))
      for (const x of p.wires) {
        if (!f.wireIds.includes(x.id)) continue
        const other = x.from[0] === cur ? x.to[0] : x.to[0] === cur ? x.from[0] : undefined
        if (other && !seen.has(other)) { seen.add(other); todo.push(other) }
      }
    }
    const neg = nets.ports(nets.of(w.from)).some(r => port(r)?.kind === 'power_neg') ? 1 : 0
    return [group, load === Infinity ? 0 : load, neg, d.get(near) ?? 0]
  }
  const byPower = (a: Wire, b: Wire) => {
    const [x, y] = [powerKey(a), powerKey(b)]
    const i = x.findIndex((v, k) => v !== y[k])
    return i < 0 ? 0 : x[i]! - y[i]!
  }
  /** Module by module, in the order its terminals are listed. */
  const byPort = (a: Wire, b: Wire) => {
    const key = (w: Wire): [number, number] => {
      const r = [w.from, w.to].find(x => ['pneumatics', 'servo_power', 'controller'].includes(roleOf(x) ?? ''))
      return r ? [p.nodes.findIndex(n => n.id === r[0]), def(r[0])!.ports.findIndex(x => x.id === r[1])] : [Infinity, 0]
    }
    const [x, y] = [key(a), key(b)]
    return x[0] === y[0] ? x[1] - y[1] : x[0] - y[0]
  }
  const wiresOf = (id: string, sort?: (a: Wire, b: Wire) => number) => [...(byStep.get(id) ?? [])].sort(sort)

  // CAN wires per bus in true order: walk outwards from the controller (from each bus port of a Systemcore) and from each CANivore, listing every wire
  // from the part it leaves to the part it reaches.
  interface Bus { root: string; /** "S1" on a controller with several buses. */ tag: string; wires: Wire[]; nodes: string[] }
  const canBuses = (): Bus[] => {
    const rest = new Set(wiresOf('can'))
    const roots = [...p.nodes.filter(n => roleOf(n.id) === 'controller'), ...p.nodes.filter(n => roleOf(n.id) === 'can_bridge')]
      .flatMap((n) => {
        const pairs = canPairs(catalog[n.device])
        return pairs.length > 1
          ? pairs.map(c => ({ root: n.id, tag: c.tag, on: (w: Wire) => [nets.of([n.id, c.h]), nets.of([n.id, c.l])].includes(nets.of(w.from)) }))
          : [{ root: n.id, tag: '', on: (_: Wire) => true }]
      })
      .filter(r => [...rest].some(w => (w.from[0] === r.root || w.to[0] === r.root) && r.on(w)))
    const buses: Bus[] = roots.map(({ root, tag, on }) => {
      const bus: Bus = { root, tag, wires: [], nodes: [] }
      const queue = [root]
      const seen = new Set<string>()
      while (queue.length) {
        const id = queue.shift()!
        if (seen.has(id)) continue
        seen.add(id)
        bus.nodes.push(id)
        const mine = [...rest].filter(w => (w.from[0] === id || w.to[0] === id) && on(w))
          .sort((a, b) => Number(/can_l/.test(a.from[1] + a.to[1])) - Number(/can_l/.test(b.from[1] + b.to[1])))
        for (const w of mine) {
          rest.delete(w)
          bus.wires.push(w)
          if (w.from[0] === id) flipped.delete(w.id); else flipped.add(w.id)
          queue.push(w.from[0] === id ? w.to[0] : w.from[0])
        }
      }
      return bus
    })
    if (!buses.length) buses.push({ root: '', tag: '', wires: [], nodes: [] })
    buses[0]!.wires.push(...rest)
    return buses
  }

  const steps: GuideStep[] = []
  const add = (id: string, title: string, items: GuideItem[], intro?: string, extraNodes: string[] = []) => {
    if (!items.length) return
    const wires = items.flatMap(i => (i.wireId ? [p.wires.find(w => w.id === i.wireId)!] : []))
    steps.push({
      id, title, intro, items,
      nodeIds: [...new Set([...extraNodes, ...wires.flatMap(w => [w.from[0], w.to[0]])])],
      wireIds: wires.map(w => w.id),
    })
  }
  const wireItems = (id: string, ws: Wire[]) => ws.map(w => wireItem(id, w))
  const nodesWhere = (f: (d: DeviceDef) => boolean) => p.nodes.filter(n => { const d = catalog[n.device]; return !!d && f(d) })

  // One item per zone (a part in two zones goes with the first), the rest in one item; the names are cut to fit a line.
  const listed = (head: string, ids: string[]) => {
    let names = ids.map(nameOf)
    let more = 0
    const tail = (n: number) => (n ? L(` ve ${n} parça daha`, ` and ${n} more`) : '')
    while (names.length > 1 && `${head}${names.join(', ')}${tail(more)}.`.length > 90) { names = names.slice(0, -1); more++ }
    return `${head}${names.join(', ')}${tail(more)}.`
  }
  const placed = new Set<string>()
  const zoneGroups = (p.zones ?? []).flatMap((z) => {
    const ids = nodesInZone(p, z.id).filter(id => !placed.has(id))
    ids.forEach(id => placed.add(id))
    return ids.length ? [{ ...textItem('mount', `zone:${z.id}`, listed(L(`${z.name || 'Alan'}: şasiye sabitle — `, `${z.name || 'Zone'}: bolt to the frame — `), ids), ...ids), zones: undefined }] : []
  })
  const rest = p.nodes.map(n => n.id).filter(id => !placed.has(id))
  add('mount', L('Parçaları yerleştir', 'Mount the parts'), [
    textItem('mount', 'battery-off', L('Akü robota bağlı değil (SB50 ayrık).', 'Battery is not connected to the robot (SB50 unplugged).'), ...ofRole('battery')),
    textItem('mount', 'breaker-off', L('Ana şalter KAPALI.', 'Main breaker is OFF.'), ...ofRole('main_breaker')),
    ...zoneGroups,
    ...(rest.length ? [textItem('mount', 'rest', listed(zoneGroups.length ? L('Diğer parçaları şasiye sabitle: ', 'Bolt the other parts to the frame: ') : L('Parçaları şasiye sabitle: ', 'Bolt the parts to the frame: '), rest), ...rest)] : []),
  ], L('Kabloya başlamadan önce bütün parçaları yerine vidala; CAN sonlandırıcı zincirin son cihazına takılır.', 'Bolt every part in place before wiring; the CAN terminator goes on the last device of the chain.'), p.nodes.map(n => n.id))

  const pd = names.get(ofRole('pd')[0] ?? '') ?? 'PD'
  add('main', L('Akü, ana şalter ve dağıtım kartı girişi', 'Battery, main breaker and distribution input'), wireItems('main', wiresOf('main')),
    L(`Akü + → şalter BATT, şalter AUX → ${pd} +, akü − → ${pd} −; hepsi en az 6 AWG.`, `Battery + → breaker BATT, breaker AUX → ${pd} +, battery − → ${pd} −; all at least 6 AWG.`))

  const pdNodes = nodesWhere(d => d.role === 'pd' || d.role === 'sub_pd').sort((a, b) => Number(roleOf(b.id) === 'pd') - Number(roleOf(a.id) === 'pd'))
  add('fuses', L('Sigorta ve şalterleri tak', 'Install fuses and breakers'), pdNodes.flatMap((n) => {
    const slots = catalog[n.device]!.slots ?? []
    return Object.entries(n.slots ?? {}).flatMap(([slotId, amps]) => {
      const slot = slots.find(s => s.id === slotId)
      if (!slot) return []
      return [textItem('fuses', `${n.id}:${slotId}`,
        L(`${nameOf(n.id)} ${channelNo(slot.group, L)}: ${amps} A ${slot.type === 'ato' ? 'şalter' : 'sigorta'} tak, kablo en az ${minAwgFor(slot.type, amps)} AWG.`, `${nameOf(n.id)} ${channelNo(slot.group, L)}: install a ${amps} A ${slot.type === 'ato' ? 'breaker' : 'fuse'}, wire at least ${minAwgFor(slot.type, amps)} AWG.`), n.id)]
    })
  }), L('Her kanala yazılan sigortayı tak; o kanalın kablosu yazılan kalınlıktan ince olmasın.', 'Put the listed fuse in each channel; that channel’s wire must not be thinner than stated.'), pdNodes.map(n => n.id))

  add('branches', L('Güç kolları: dağıtım kartı kanalından cihaza', 'Power branches: distribution channel to device'), wireItems('branches', wiresOf('branches', byPower)),
    L('Her kanalda önce kırmızı +, sonra aynı kanalın siyah − kablosunu bağla.', 'On each channel connect the red + first, then the black − of the same channel.'))

  add('motors', L('Motor faz kabloları', 'Motor phase wires'), wireItems('motors', wiresOf('motors')),
    L('Fazları sürücüde ve motorda aynı harfe bağla; fırçalı motorun iki ucu iki çıkışa gider.', 'Connect each phase to the same letter; a brushed motor’s two leads take two outputs.'))

  const vrms = nodesWhere(d => d.role === 'regulator' || d.role === 'sub_pd' || d.role === 'converter')
  const hasVrm = vrms.some(n => roleOf(n.id) === 'regulator'), hasMpm = vrms.some(n => roleOf(n.id) === 'sub_pd')
  const hasConverter = vrms.some(n => roleOf(n.id) === 'converter')
  add('regulators', hasConverter ? L('Regülatör çıkışları', 'Regulator outputs') : hasVrm && hasMpm ? L('VRM ve MPM çıkışları', 'VRM and MPM outputs') : hasMpm ? L('MPM çıkışları', 'MPM outputs') : L('VRM çıkışları', 'VRM outputs'),
    wireItems('regulators', wiresOf('regulators', byPower)),
    L(`${vrms.map(n => nameOf(n.id)).join(', ')} çıkışlarına yalnız aşağıdaki cihazları bağla.`, `Connect only the devices below to the outputs of ${vrms.map(n => nameOf(n.id)).join(', ')}.`), vrms.map(n => n.id))

  add('leds', L('LED şeridi kabloları', 'LED strip wires'), wireItems('leds', wiresOf('leds', byPower)),
    L("Şeride 5V'u regülatörden ya da CANdle'dan ver, kontrolcüden değil; veri ve GND'yi süren cihazla ortakla.", 'Feed the strip 5V from a regulator or a CANdle, not the robot controller; data and ground come from the device that drives it.'))

  add('rio', L(`${ctl}, radyo ve RSL gücü`, `${ctl}, radio and RSL power`), wireItems('rio', wiresOf('rio', byPower)),
    L(`${ctl} ve radyoyu 10 A kanallardan besle; RSL'de La ile Lb arasına kısa bir köprü tak.`, `Feed the ${ctl} and radio from 10 A channels; put a short jumper between La and Lb on the RSL.`))

  add('net', L('Ethernet ve USB kabloları', 'Ethernet and USB cables'), wireItems('net', wiresOf('net')),
    L('Hazır kablolardır: soyma yok, yalnız tak.', 'These are ready-made cables: nothing to strip, just plug them in.'))

  const buses = canBuses()
  const canNodes = new Set(buses.flatMap(b => b.nodes))
  const termOf = (n: ProjectNode) => catalog[n.device]?.canTermination === 'fixed' || (catalog[n.device]?.canTermination === 'switch' && n.termination === true)
  const canBusStep = (b: Bus, first: boolean) => {
    const id = first ? 'can' : `can:${b.root}${b.tag && `:${b.tag}`}`
    const rootNode = node(b.root)
    const isRio = roleOf(b.root) === 'controller'
    const onBus = b.nodes.map(node).filter((n): n is ProjectNode => !!n)
    const peerOf = (term: ProjectNode) => {
      const w = b.wires.find(x => x.from[0] === term.id || x.to[0] === term.id)
      const other = w && (w.from[0] === term.id ? w.to[0] : w.from[0])
      return other ? nameOf(other) : undefined
    }
    const start = rootNode ? `${nameOf(b.root)}${b.tag && ` ${b.tag}`}` : ctl
    // Each bus has its own CAN H colour (canBus.ts): name the colours this one is drawn in.
    const colorAt = (kind: 'can_h' | 'can_l', usual: string) => wireColorName(b.wires.find(w => [w.from, w.to].some(r => catalog[node(r[0])?.device ?? '']?.ports.find(q => q.id === r[1])?.kind === kind))?.color ?? usual, lang).toLocaleLowerCase(lang)
    const intro = L(`${start}${isRio ? '' : ` (${ctl} hattından ayrı)`} ile başla, zincirin sonuna doğru bağla: ${colorAt('can_h', 'yellow')} CANH, ${colorAt('can_l', 'green')} CANL.`, `Start at ${start}${isRio ? '' : ` (separate from the ${ctl} bus)`} and wire towards the end of the chain: ${colorAt('can_h', 'yellow')} CANH, ${colorAt('can_l', 'green')} CANL.`)
    const switches = onBus.filter(n => catalog[n.device]?.canTermination === 'switch').map((n) => {
      const isRoot = n.id === b.root
      if (n.termination) return textItem(id, `term:${n.id}`, isRoot
        ? L(`${nameOf(n.id)}: sonlandırma açık kalsın (hattın başı).`, `${nameOf(n.id)}: leave termination on (start of the bus).`)
        : L(`${nameOf(n.id)}: TERM anahtarını AÇ (zincirin sonu).`, `${nameOf(n.id)}: turn the TERM switch ON (end of the chain).`), n.id)
      return textItem(id, `term:${n.id}`, isRoot
        ? L(`${nameOf(n.id)}: sonlandırmayı yazılımla AÇ (hattın başı).`, `${nameOf(n.id)}: enable termination in software (start of the bus).`)
        : L(`${nameOf(n.id)}: TERM anahtarı KAPALI kalsın (zincirin ortası).`, `${nameOf(n.id)}: leave the TERM switch OFF (middle of the chain).`), n.id)
    })
    const terms = onBus.filter(n => roleOf(n.id) === 'terminator').map(n => textItem(id, `term:${n.id}`,
      L(`${nameOf(n.id)}: ${peerOf(n) ?? 'son cihaz'} sonrasına tak (zincirin sonu, 120 Ω).`, `${nameOf(n.id)}: plug in after ${peerOf(n) ?? 'the last device'} (end of the chain, 120 Ω).`), n.id))
    const ids = [...onBus, ...(first ? p.nodes.filter(n => !canNodes.has(n.id)) : [])].filter(n => n.canId !== undefined)
      .map(n => textItem(id, `id:${n.id}`, L(`${nameOf(n.id)}: CAN ID ${n.canId} ata.`, `${nameOf(n.id)}: set CAN ID ${n.canId}.`), n.id))
    add(id, buses.length > 1 ? L(`CAN zinciri: ${start}`, `CAN chain: ${start}`) : L('CAN zinciri', 'CAN chain'),
      [...wireItems(id, b.wires), ...switches, ...terms, ...ids], intro, onBus.filter(n => termOf(n) || roleOf(n.id) === 'terminator').map(n => n.id))
  }
  buses.forEach((b, i) => canBusStep(b, i === 0))

  const airWires = wireItems('pneumatics', wiresOf('pneumatics', byPort))
  const modules = nodesWhere(d => d.role === 'pneumatics').filter(n => wiresOf('pneumatics').some(w => [w.from[0], w.to[0]].includes(n.id)))
  add('pneumatics', L('Pnömatik kablolar', 'Pneumatics wires'), [
    // The voltage is set before anything is powered (REV: set it before applying power), so it comes first.
    ...modules.map((n) => {
      const v = n.volts ?? DEFAULT_SOLENOID_VOLTS
      return textItem('pneumatics', `volts:${n.id}`, n.device === 'pcm'
        ? L(`${nameOf(n.id)}: VSOL jumper'ını ${v}V konumuna tak.`, `${nameOf(n.id)}: put the VSOL jumper on ${v}V.`)
        : L(`${nameOf(n.id)}: solenoid gerilim anahtarını ${v}V yap.`, `${nameOf(n.id)}: set the solenoid voltage switch to ${v}V.`), n.id)
    }),
    ...airWires,
  ], L('Önce gerilimi ayarla; sonra kompresör, basınç şalteri ve valfleri modüle bağla.', 'Set the voltage first; then wire the compressor, the pressure switch and the valves to the module.'))

  add('servos', L('Servo kabloları', 'Servo wires'), wireItems('servos', wiresOf('servos', byPort)),
    L("Her servonun S, 6V ve GND uçları tek fiştir; üçü de aynı porta girer.", 'S, 6V and GND of a servo are one plug; all three go into the same port.'))

  const i2c = wiresOf('io').some(w => [w.from, w.to].some(r => /^i2c/.test(r[1])))
  add('io', L('Sensör kabloları', 'Sensor wires'), wireItems('io', wiresOf('io')),
    i2c && ctl === 'roboRIO'
      ? L('DIO sensörlerini aynı numaralı S, 5V ve GND pinlerine, I2C sensörlerini I2C portuna tak.', 'DIO sensors go on the S, 5V and GND pins of one number; I2C sensors on the I2C port.')
      : ctl === 'roboRIO'
      ? L('Sensör kablolarını roboRIO DIO\'da aynı numaralı S, 5V ve GND pinlerine tak.', 'Plug each sensor into the roboRIO DIO header’s S, 5V and GND pins of the same number.')
      : L(`Sensör kablolarını ${ctl} Smart I/O'da aynı numaralı S, + (3,3V) ve - pinlerine tak.`, `Plug each sensor into the S, + (3.3V) and - pins of the same ${ctl} Smart I/O port.`))

  add('final', L('Güç vermeden önce son kontroller', 'Final checks before power'), [
    textItem('final', 'tug', L('Her kabloyu hafifçe çek; hiçbir uç çıkmasın.', 'Tug every wire gently; no end may come out.')),
    textItem('final', 'bare', L('Terminal dışında çıplak bakır kalmasın.', 'No bare copper may show outside a terminal.')),
    textItem('final', 'polarity', L('Kutupları kontrol et: kırmızı +, siyah −.', 'Check polarity: red +, black −.')),
    textItem('final', 'validate', L('"Doğrula"ya bas ve bulguları gider.', 'Press “Check” and fix the findings.')),
    textItem('final', 'power', L('Aküyü bağla, şalteri aç, LED\'lere bak.', 'Connect the battery, close the breaker, watch the LEDs.'), ...ofRole('battery'), ...ofRole('main_breaker')),
  ], L('Güç vermeden önce son bir tur.', 'One last pass before power.'))
  return steps
}

/** Sources actually quoted by the steps, plus the R622 manual when a fuse step exists. */
export function usedSources(steps: GuideStep[]): GuideSource[] {
  const ids = new Set<string>(['wpilib-practices'])
  for (const s of steps) {
    if (s.id === 'fuses') ids.add('frc-manual')
    for (const i of s.items) for (const e of [i.wire?.from, i.wire?.to]) if (e?.src) ids.add(e.src)
  }
  return GUIDE_SOURCES.filter(s => ids.has(s.id))
}

/** "12 mm soy, kolu kaldır-tak" for one end; undefined when there is nothing to do there. */
export function endText(e: GuideEnd, unit: LengthUnit = 'metric', lang: Lang = 'tr'): string | undefined {
  const L = translator(lang)
  const strip = e.stripMm !== undefined ? L(`${formatLength(e.stripMm, unit, e.stripIn, lang)} soy`, `strip ${formatLength(e.stripMm, unit, e.stripIn, lang)}`) : undefined
  return [strip, e.act].filter(Boolean).join(', ') || undefined
}

/** One line per end with something to do ("PDH ucu: 12 mm soy, kolu kaldır-tak"); one "İki uç" line when both say the same. */
export function endLines(w: GuideWire, unit: LengthUnit = 'metric', lang: Lang = 'tr'): string[] {
  const L = translator(lang)
  const [a, b] = [endText(w.from, unit, lang), endText(w.to, unit, lang)]
  if (a && a === b && w.from.part === w.to.part) return [L(`İki uç: ${a}`, `Both ends: ${a}`)]
  return [a && L(`${w.from.part} ucu: ${a}`, `${w.from.part} end: ${a}`), b && L(`${w.to.part} ucu: ${b}`, `${w.to.part} end: ${b}`)].filter((x): x is string => !!x)
}

/**
 * End lines most wires of a step share (at least 3 and half of them: said once under the step intro, dropped from those
 * items) and each item's own remaining lines. Items whose end differs keep their own line.
 */
export function stepLines(step: GuideStep, unit: LengthUnit = 'metric', lang: Lang = 'tr'): { common: string[]; items: Map<string, string[]> } {
  const wires = step.items.filter(i => i.wire)
  const all = new Map(wires.map(i => [i.id, endLines(i.wire!, unit, lang)]))
  const count = new Map<string, number>()
  for (const ls of all.values()) for (const l of new Set(ls)) count.set(l, (count.get(l) ?? 0) + 1)
  const common = [...count].filter(([, n]) => n >= 3 && n >= wires.length / 2).map(([l]) => l)
  return { common, items: new Map([...all].map(([id, ls]) => [id, ls.filter(l => !common.includes(l))])) }
}

/** "Kırmızı · 12 AWG"; ready-made Ethernet and USB cables have no colour or gauge. */
export function wireLine(w: GuideWire, lang: Lang = 'tr'): string {
  const L = translator(lang)
  if (w.cable === 'sensor') return L('Motorun sensör kablosu', 'Motor sensor cable')
  if (w.cable === 'mxp') return L('MXP uzatma kablosu', 'MXP extension cable')
  if (w.cable) return w.cable === 'usb' ? L('Hazır USB kablosu', 'Ready-made USB cable') : L('Hazır Ethernet kablosu', 'Ready-made Ethernet cable')
  return `${w.colorName} · ${w.awg} AWG`
}

/** The guide as Markdown, ticked items marked with [x]. */
export function guideMarkdown(name: string, steps: GuideStep[], done: ReadonlySet<string> = new Set(), unit: LengthUnit = 'metric', lang: Lang = 'tr'): string {
  const L = translator(lang)
  const out = [L(`# ${name} — kurulum rehberi`, `# ${name} — build guide`), '', L('_ElectroWare ile hazırlandı._', '_Made with ElectroWare._'), '']
  steps.forEach((s, i) => {
    out.push(`## ${i + 1}. ${s.title}`, '')
    const { common, items } = stepLines(s, unit, lang)
    if (s.intro) out.push(s.intro, '')
    if (common.length) out.push(L(`Her kabloda — ${common.join('; ')}.`, `On every wire — ${common.join('; ')}.`), '')
    for (const it of s.items) {
      out.push(`- [${done.has(it.id) ? 'x' : ' '}] ${it.zones?.length ? `[${it.zones.join(', ')}] ` : ''}${it.text}`)
      if (it.wire) out.push(`  - ${wireLine(it.wire, lang)}`, ...(items.get(it.id) ?? []).map(l => `  - ${l}`))
    }
    out.push('')
  })
  const src = usedSources(steps)
  if (src.length && steps[0]?.id !== 'empty') out.push(L('## Kaynaklar', '## Sources'), '', ...src.map(x => `- ${L(x.title, x.en)}: ${x.url}`), '')
  return out.join('\n')
}
