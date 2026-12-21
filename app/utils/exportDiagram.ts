import { toPng, toSvg } from 'html-to-image'

const PAD = 48

/** Renders the whole circuit (not just the visible part) to a data URL, without touching the user's viewport. */
export async function diagramImage(format: 'png' | 'svg'): Promise<string> {
  // The pane carries the pan/zoom transform; the minimap and controls live outside it.
  const el = document.querySelector<HTMLElement>('.vue-flow__transformationpane')
  const parts = [...document.querySelectorAll('.vue-flow__node, .vue-flow__edge-path')]
  if (!el || !parts.length) throw new Error('Dışa aktarılacak devre yok.')
  // Bounds come from the rendered DOM (nodes and wire paths, rotation included), converted from screen to flow pixels.
  const pane = el.getBoundingClientRect()
  const zoom = pane.width / el.offsetWidth
  const rects = parts.map(n => n.getBoundingClientRect())
  const left = (Math.min(...rects.map(r => r.left)) - pane.left) / zoom
  const top = (Math.min(...rects.map(r => r.top)) - pane.top) / zoom
  const width = Math.ceil((Math.max(...rects.map(r => r.right)) - pane.left) / zoom - left + PAD * 2)
  const height = Math.ceil((Math.max(...rects.map(r => r.bottom)) - pane.top) / zoom - top + PAD * 2)
  const opts = {
    backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--elf-background').trim(),
    width,
    height,
    style: { width: `${width}px`, height: `${height}px`, transform: `translate(${PAD - left}px, ${PAD - top}px) scale(1)` },
  }
  return format === 'png' ? toPng(el, { ...opts, pixelRatio: 2 }) : toSvg(el, opts)
}

export function downloadUrl(url: string, fileName: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
}

export const slug = (name: string) =>
  name.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'proje'

export async function exportDiagram(format: 'png' | 'svg', fileName: string): Promise<void> {
  downloadUrl(await diagramImage(format), `${slug(fileName)}.${format}`)
}
