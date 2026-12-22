// Lengths the app shows, in the unit the user picked. Wire gauge stays AWG in both.
export type LengthUnit = 'metric' | 'inch'

/** Turkish writes decimals with a comma, English with a point. */
export const decimal = (n: number, lang: 'tr' | 'en' = 'tr') => (lang === 'en' ? String(n) : String(n).replace('.', ','))

/**
 * "12 mm" or "0,47 in". `inch` is the manufacturer's own inch figure when the source gives one (shown as is);
 * otherwise millimetres are converted and rounded to two decimals.
 */
export function formatLength(mm: number, unit: LengthUnit, inch?: number, lang: 'tr' | 'en' = 'tr'): string {
  if (unit === 'metric') return `${decimal(Math.round(mm * 10) / 10, lang)} mm`
  return `${decimal(inch ?? Math.round((mm / 25.4) * 100) / 100, lang)} in`
}
