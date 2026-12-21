/** Wire colour ids (matching the --color-wire-* tokens in main.css) with Turkish names, and the AWG sizes the app offers. */
export const WIRE_COLORS = [
  { id: 'red', name: 'Kırmızı' },
  { id: 'black', name: 'Siyah' },
  { id: 'yellow', name: 'Sarı' },
  { id: 'green', name: 'Yeşil' },
  { id: 'white', name: 'Beyaz' },
  { id: 'blue', name: 'Mavi' },
  { id: 'brown', name: 'Kahverengi' },
  { id: 'orange', name: 'Turuncu' },
] as const

export const WIRE_AWGS = [6, 12, 14, 18, 22] as const

/** Canvas stroke width (px) per offered AWG. */
export const WIRE_STROKE: Record<(typeof WIRE_AWGS)[number], number> = { 6: 6, 12: 4, 14: 3.5, 18: 3, 22: 2 }
