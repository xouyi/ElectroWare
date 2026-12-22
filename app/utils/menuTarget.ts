import type { Pt } from '../../shared/route'

/** What a right-click landed on; `at` is the point in canvas pixels. */
export type MenuTarget =
  | { kind: 'node' | 'wire' | 'zone' | 'note'; id: string; at: Pt }
  | { kind: 'canvas'; at: Pt }
