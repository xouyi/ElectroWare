// The 2027 season. Until the manual is out a check has one of two sources, and its tag says which:
//   the preview tag  FIRST announced it for 2027 (the posts below; drafts, not rule text)
//   'R615 (2026)'    nothing is announced, so the 2026 manual rule is taken over (`cite` in validate.ts adds the year)
//   https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-1
//   https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2
//   https://community.firstinspires.org/2026-systemcore-on-sale-date-update (only legal controller in 2027)
// Also read on 2026-12-29, no electrical rules in it: https://www.firstinspires.org/community-blog/2027-game-manual-updates
// The manual comes out on 2027-01-09: check every line here against it, then replace the preview tag with rule numbers.
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import type { Project } from '../../project'
import type { Tr } from '../../i18n'
import type { Finding, Rule } from '../validate'
import { previewTag } from './can'

/** Most motors on a 2027 robot (part 1). Whether servos count is not announced; the message says so. */
export const MAX_MOTORS_2027 = 18

const isMotor = (d: DeviceDef | undefined) => d?.role === 'motor' || d?.integratedMotor === true

/** What the previews take out of the legal parts; today that is the roboRIO. */
const seasonLegality: Rule = ({ project: p, L }) => p.nodes.filter(n => (catalog[n.device]?.legalUntil ?? Infinity) < 2027).map((n): Finding => {
  const name = n.label ?? catalog[n.device]!.name
  return { severity: 'error', rule: previewTag(L), nodeIds: [n.id], wireIds: [], message: L(`${name} 2027 sezonunda resmi maçta kullanılamaz; tek yasal ana kontrolcü Systemcore.`, `${name} is not legal in official 2027 matches; Systemcore is the only legal main controller.`) }
})

const motorLimit: Rule = ({ project: p, L }) => {
  const motors = p.nodes.filter(n => isMotor(catalog[n.device]))
  return motors.length > MAX_MOTORS_2027
    ? [{ severity: 'error', rule: previewTag(L), nodeIds: motors.map(n => n.id), wireIds: [], message: L(`Robotta ${motors.length} motor var; 2027'de en çok ${MAX_MOTORS_2027} motor olabilir. Servoların sayılıp sayılmadığı henüz açıklanmadı; burada sayılmıyor.`, `The robot has ${motors.length} motors; in 2027 there may be at most ${MAX_MOTORS_2027}. Whether servos count is not announced yet; they are not counted here.`) }]
    : []
}

export const seasonRules: Rule[] = [seasonLegality, motorLimit]

/** Announced 2027 changes that a wiring drawing cannot show, for the eye: the printed checklist and the season note. */
export const manualChecks2027 = (L: Tr): string[] => [
  L('Röle (Spike vb.) yok; pnömatik için pnömatik kontrolcü, diğer işler için motor sürücüsü kullanılıyor', 'No relays (Spike etc.); pneumatics run from a pneumatics controller, other loads from a motor controller'),
  L('Eski Talon ve Victor SP motor sürücüsü yok', 'No original Talon or Victor SP motor controllers'),
  L("BAG ve Mini-CIM motorlar yalnız 20A'lik şalterin arkasında", 'BAG and Mini-CIM motors only behind a 20 A breaker'),
  L('Motor devrelerinde özel baskı devre (PCB) bağlantısı yok; sinyal ve özel devreler dışında hazır (COTS) konnektör kullanılıyor', 'No custom PCB connections on motor circuits; COTS connectors everywhere except signal-level and custom circuits'),
  L('Avantaj için ısıtılan ya da soğutulan parça (akü, şalter) yok', 'No part (battery, breaker) is heated or cooled to gain an advantage'),
  L('USB powerbank en çok 100 Wh', 'USB battery packs hold at most 100 Wh'),
]
