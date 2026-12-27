/** Layout choice by viewport size in CSS px. `compact`: a phone, or a window too small for the three columns. */
export function deviceMode(width: number, height: number): { compact: boolean; landscape: boolean } {
  return { compact: height < 500 || width < 1024, landscape: width > height }
}
