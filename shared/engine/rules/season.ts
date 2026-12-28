// What a season allows. 2027 is a preview: FIRST's two blog posts and the control system announcement, not rule text.
//   https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-1
//   https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2
//   https://community.firstinspires.org/2026-systemcore-on-sale-date-update (only legal controller in 2027)
// The manual comes out on 2027-01-09: check every line here against it, then replace the preview tag with rule numbers.
import { catalog } from '../../catalog'
import type { DeviceDef } from '../../catalog'
import type { Project } from '../../project'
import type { Tr } from '../../i18n'
import type { Finding, Rule } from '../validate'
import { isNewController, previewTag } from './can'

/** Most motors on a 2027 robot (part 1). Whether servos count is not announced; the message says so. */
export const MAX_MOTORS_2027 = 18

const isMotor = (d: DeviceDef | undefined) => d?.role === 'motor' || d?.integratedMotor === true

const seasonLegality: Rule = ({ project: p, L }) => {
  const season = Number(p.ruleset)
  return p.nodes.flatMap((n): Finding[] => {
    const d = catalog[n.device]
    if (!d) return []
    const name = n.label ?? d.name
    if (d.legalFrom !== undefined && season < d.legalFrom) {
      return [isNewController(d)
        ? { severity: 'warning', rule: 'R701', nodeIds: [n.id], wireIds: [], message: L("Systemcore 2026 sezonunda resmi maçta kullanılamaz (R701 roboRIO ister); 2027'de tek yasal kontrolcüdür. 2027 robotu için proje sezonunu 2027 yap.", 'Systemcore is not legal in official 2026 matches (R701 requires a roboRIO); in 2027 it is the only legal controller. For a 2027 robot, set the project season to 2027.') }
        : { severity: 'warning', rule: previewTag(L), nodeIds: [n.id], wireIds: [], message: L(`${name} 2027 sezonu için onaylandı; 2026 kılavuzunda yer almıyor. 2027 robotu için proje sezonunu 2027 yap.`, `${name} is approved for the 2027 season; the 2026 manual does not list it. For a 2027 robot, set the project season to 2027.`) }]
    }
    if (d.legalUntil !== undefined && season > d.legalUntil) {
      return [{ severity: 'error', rule: previewTag(L), nodeIds: [n.id], wireIds: [], message: L(`${name} ${season} sezonunda resmi maçta kullanılamaz; tek yasal ana kontrolcü Systemcore.`, `${name} is not legal in official ${season} matches; Systemcore is the only legal main controller.`) }]
    }
    return []
  })
}

const motorLimit: Rule = ({ project: p, L }) => {
  const motors = p.nodes.filter(n => isMotor(catalog[n.device]))
  return p.ruleset === '2027' && motors.length > MAX_MOTORS_2027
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
