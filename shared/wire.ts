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
