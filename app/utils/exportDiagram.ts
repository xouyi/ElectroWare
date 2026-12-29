import { toPng, toSvg } from 'html-to-image'

const PAD = 48
const LIGHT_THEME = 'bloomelf'

// Copying every computed property of every element made the swerve SVG about 13 MB; these are the ones the canvas uses.
const STYLE_PROPS = [
  'display', 'position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'max-width', 'box-sizing', 'overflow',
  'transform', 'transform-origin', 'translate', 'rotate', 'scale', 'z-index', 'opacity', 'visibility',
  'flex-direction', 'align-items', 'justify-content', 'padding', 'text-align', 'white-space', 'overflow-wrap', 'line-height',
  'font-family', 'font-size', 'font-weight', 'letter-spacing', 'color', 'background-color',
  'border', 'border-color', 'border-style', 'border-width', 'border-radius', 'outline', 'outline-offset',
  'fill', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap',
]
// Device photos are ~1024px renders drawn at a few hundred pixels: embed each at most this size.
const IMAGE_MAX = 640

async function shrinkImage(url: string): Promise<Blob | undefined> {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob())
  const k = Math.min(1, IMAGE_MAX / Math.max(bitmap.width, bitmap.height))
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * k), Math.round(bitmap.height * k))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  // The photos are flattened onto the canvas colour (scripts/device-image.sh), so a lossy format loses nothing visible.
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.85 })
}

/** Renders the whole circuit (not just the visible part) to a data URL, without touching the user's viewport.
 *  `light` draws it with the light theme's tokens whatever theme the app shows (print, "açık zemin").
 *  `root` picks the canvas: the user's by default, a subsystem sheet's offscreen one otherwise. */
export async function diagramImage(format: 'png' | 'svg', light = false, root: ParentNode = document): Promise<string> {
  // A zoomed-out view hides the virtual-wire tags; the export (drawn at scale 1) has them, and its bounds count them.
  const compact = document.querySelector('.sim-compact')
  compact?.classList.remove('sim-compact')
  try { return await render(format, light, root) }
  finally { compact?.classList.add('sim-compact') }
}

async function render(format: 'png' | 'svg', light: boolean, root: ParentNode): Promise<string> {
  // The pane carries the pan/zoom transform; the minimap and controls live outside it.
  const el = root.querySelector<HTMLElement>('.vue-flow__transformationpane')
  const parts = [...root.querySelectorAll('.vue-flow__node, .vue-flow__edge-path, .vue-flow__edge, .sim-zone, .sim-zone-head > div, .sim-note, .sim-stub')]
  if (!el || !parts.length) throw new Error(L('Dışa aktarılacak devre yok.', 'There is no circuit to export.'))
  // Bounds come from the rendered DOM (nodes and wire paths, rotation included), converted from screen to flow pixels.
  const pane = el.getBoundingClientRect()
  const zoom = pane.width / el.offsetWidth
  const rects = parts.map(n => n.getBoundingClientRect())
  const left = (Math.min(...rects.map(r => r.left)) - pane.left) / zoom
  const top = (Math.min(...rects.map(r => r.top)) - pane.top) / zoom
  const width = Math.ceil((Math.max(...rects.map(r => r.right)) - pane.left) / zoom - left + PAD * 2)
  const height = Math.ceil((Math.max(...rects.map(r => r.bottom)) - pane.top) / zoom - top + PAD * 2)
  const theme = el.getAttribute('data-theme')
  if (light) el.setAttribute('data-theme', LIGHT_THEME)
  const images = new Map<string, Promise<Blob | undefined>>()
  const opts = {
    includeStyleProperties: STYLE_PROPS,
    resources: {
      resolve: ({ url, kind }: { url: string; kind: string }) => {
        if (kind !== 'image' || url.startsWith('data:')) return undefined
        if (!images.has(url)) images.set(url, shrinkImage(url).catch(() => undefined))
        return images.get(url)
      },
    },
    // Editing chrome (handles, selection frames, tags, placeholders, hit areas) carries data-export-skip.
    filter: (n: Node) => !(n instanceof Element && n.hasAttribute('data-export-skip')),
    // The canvas itself is painted with the card token, so the export matches what is on screen.
    backgroundColor: getComputedStyle(light ? el : document.documentElement).getPropertyValue('--elf-card').trim(),
    width,
    height,
    style: { width: `${width}px`, height: `${height}px`, transform: `translate(${PAD - left}px, ${PAD - top}px) scale(1)` },
  }
  // Zone titles counter-scale with the zoom of the view; the export is drawn at scale 1, so they must not.
  const layers = [...root.querySelectorAll<HTMLElement>('.sim-k')]
  const kept = layers.map(l => l.style.getPropertyValue('--k'))
  layers.forEach(l => l.style.setProperty('--k', '1'))
  el.style.setProperty('--nk', '1')
  const dimmed = [...el.querySelectorAll<SVGElement | HTMLElement>('[data-dim]')]
  // Parts carry their dim level inline, so it is put back rather than removed.
  const opacity = dimmed.map(d => d.style.opacity)
  dimmed.forEach(d => d.style.opacity = '1')
  try {
    if (format === 'png') return await toPng(el, { ...opts, pixelRatio: 2 })
    // toSvg paints the background on the shifted pane only, leaving part of the sheet bare: a full-size rect fills it.
    const url = await toSvg(el, opts)
    const at = url.indexOf(',') + 1
    const svg = decodeURIComponent(url.slice(at)).replace(/^<svg[^>]*>/, m => `${m}<rect width="100%" height="100%" fill="${opts.backgroundColor}"/>`)
    return url.slice(0, at) + encodeURIComponent(svg)
  }
  finally {
    layers.forEach((l, i) => l.style.setProperty('--k', kept[i]!))
    el.style.removeProperty('--nk')
    dimmed.forEach((d, i) => d.style.opacity = opacity[i]!)
    if (light) theme === null ? el.removeAttribute('data-theme') : el.setAttribute('data-theme', theme)
  }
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

export async function exportDiagram(format: 'png' | 'svg', fileName: string, light = false): Promise<void> {
  downloadUrl(await diagramImage(format, light), `${slug(fileName)}.${format}`)
}
