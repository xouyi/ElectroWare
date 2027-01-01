// The examples the editor offers, simplest first: the Examples menu, the empty canvas and the files under examples/ all read this list.
import { swerveRobot } from './engine/fixtures'
import { competitionRobot, kitbotRobot, multiBusRobot, pneumaticRobot } from './engine/guideSchematics'
import type { Lang } from './i18n'
import type { Project } from './project'

export interface Example {
  make: (lang?: Lang) => Project
  name: Record<Lang, string>
  /** One short line on what is in it. */
  about: Record<Lang, string>
  /** File name under examples/{lang}/, without the extension. */
  file: Record<Lang, string>
}

export const EXAMPLES: Example[] = [
  {
    make: kitbotRobot,
    name: { tr: 'Kitbot tank sürüş', en: 'Kitbot tank drive' },
    about: { tr: 'Başlangıç: 4 SPARK MAX + NEO', en: 'Start here: 4 SPARK MAX + NEO' },
    file: { tr: 'kitbot-tank-surus', en: 'kitbot-tank-drive' },
  },
  {
    make: swerveRobot,
    name: { tr: 'Swerve şasi', en: 'Swerve chassis' },
    about: { tr: '4 modül, jiroskop, Limelight', en: '4 modules, gyro, Limelight' },
    file: { tr: 'swerve-sasi', en: 'swerve-chassis' },
  },
  {
    make: pneumaticRobot,
    name: { tr: 'Pnömatik robot', en: 'Pneumatic robot' },
    about: { tr: 'Kompresör, basınç şalteri, 2 valf', en: 'Compressor, pressure switch, 2 valves' },
    file: { tr: 'pnomatik-robot', en: 'pneumatic-robot' },
  },
  {
    make: competitionRobot,
    name: { tr: 'Systemcore yarışma robotu', en: 'Systemcore competition robot' },
    about: { tr: 'Shooter, kol, intake, sensörler, LED', en: 'Shooter, arm, intake, sensors, LEDs' },
    file: { tr: 'systemcore-yarisma-robotu', en: 'systemcore-competition-robot' },
  },
  {
    make: multiBusRobot,
    name: { tr: 'Çok hatlı Systemcore robotu', en: 'Multi-bus Systemcore robot' },
    about: { tr: 'Beş CAN hattı, her biri ayrı renkte', en: 'Five CAN buses, each in its own colour' },
    file: { tr: 'cok-hatli-systemcore-robotu', en: 'multi-bus-systemcore-robot' },
  },
]
