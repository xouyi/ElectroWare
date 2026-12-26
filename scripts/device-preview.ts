// Usage: bun scripts/device-preview.ts <deviceId>
// Writes .preview/<deviceId>.svg (and .png when ImageMagick is installed) showing catalog ports, slots
// and labels drawn over the device image, to check pin alignment by eye.
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { catalog } from '../shared/catalog/index'

const id = process.argv[2]
const d = id ? catalog[id] : undefined
if (!d) {
  console.error(`Usage: bun scripts/device-preview.ts <deviceId>\nKnown ids: ${Object.keys(catalog).join(', ')}`)
  process.exit(1)
}

const s = Math.round(1000 / d.width) // px per grid cell
const W = d.width * s
const H = d.height * s
const colors: Record<string, string> = {
  power_pos: '#ef4444', power_neg: '#e5e5e5', can_h: '#facc15', can_l: '#22c55e',
  motor_phase: '#a855f7', signal: '#38bdf8', ethernet: '#f97316',
}
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')

let image = ''
const imgPath = d.image ? `public${d.image}` : ''
if (imgPath && existsSync(imgPath)) {
  const b64 = readFileSync(imgPath).toString('base64')
  image = `<image href="data:image/webp;base64,${b64}" width="${W}" height="${H}" preserveAspectRatio="none"/>`
}

const ports = d.ports.map(p => {
  const cx = p.x * s, cy = p.y * s
  return `<circle cx="${cx}" cy="${cy}" r="${s * 0.15}" fill="${colors[p.kind] ?? '#fff'}" stroke="#000" stroke-width="2"/>`
    + `<text x="${cx + s * 0.25}" y="${cy + s * 0.12}" font-size="${s * 0.3}" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${esc(p.label)}</text>`
}).join('\n')

const labels = (d.labels ?? []).map(l =>
  `<text x="${l.x * s}" y="${l.y * s}" font-size="${s * 0.35}" fill="#ffcc00" text-anchor="middle" dominant-baseline="central" font-family="monospace">${esc(l.text)}</text>`,
).join('\n')

const slots = (d.slots ?? []).map((t) => {
  const w = s * 22 / 16, h = s * (t.type === 'ato' ? 12 : 10) / 16 // the app's box, 16 px per cell
  return `<rect x="${t.x * s - w / 2}" y="${t.y * s - h / 2}" width="${w}" height="${h}" fill="none" stroke="#f0f" stroke-width="2"/>`
}).join('\n')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#050505"/>
${image}
<rect width="${W}" height="${H}" fill="none" stroke="#ffcc00" stroke-width="2"/>
${slots}
${labels}
${ports}
</svg>`

mkdirSync('.preview', { recursive: true })
const out = `.preview/${d.id}.svg`
await Bun.write(out, svg)
console.log(`wrote ${out}`)

const magick = Bun.which('magick') ?? Bun.which('convert')
if (magick) {
  const png = `.preview/${d.id}.png`
  const r = Bun.spawnSync([magick, out, png])
  console.log(r.exitCode === 0 ? `wrote ${png}` : `png export failed: ${r.stderr.toString()}`)
}
