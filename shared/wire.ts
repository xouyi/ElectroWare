/** Wire colour ids (matching the --color-wire-* tokens in main.css) with their names, and the AWG sizes the app offers. */
export const WIRE_COLORS = [
  { id: 'red', name: 'Kırmızı', en: 'Red' },
  { id: 'black', name: 'Siyah', en: 'Black' },
  { id: 'yellow', name: 'Sarı', en: 'Yellow' },
  { id: 'green', name: 'Yeşil', en: 'Green' },
  { id: 'white', name: 'Beyaz', en: 'White' },
  { id: 'blue', name: 'Mavi', en: 'Blue' },
  { id: 'brown', name: 'Kahverengi', en: 'Brown' },
  { id: 'orange', name: 'Turuncu', en: 'Orange' },
  { id: 'lightblue', name: 'Açık mavi', en: 'Light blue' },
  { id: 'purple', name: 'Mor', en: 'Purple' },
  { id: 'grey', name: 'Gri', en: 'Grey' },
  { id: 'pink', name: 'Pembe', en: 'Pink' },
] as const

export function wireColorName(id: string, lang: 'tr' | 'en' = 'tr'): string {
  const c = WIRE_COLORS.find(x => x.id === id)
  return c ? (lang === 'en' ? c.en : c.name) : id
}

export const WIRE_AWGS = [4, 6, 10, 12, 14, 18, 22] as const

/** Canvas stroke width (px) per offered AWG. */
export const WIRE_STROKE: Record<(typeof WIRE_AWGS)[number], number> = { 4: 7, 6: 6, 10: 4.5, 12: 4, 14: 3.5, 18: 3, 22: 2 }
