// bun render.ts <file.step> <out.png> [--view top|bottom|front|back|left|right] [--px 1600] [--rot deg]
//   [--color <meshIndex|name-substring>=r,g,b ...] [--default r,g,b] [--skip 0-25,69-72] [--band x:0:11.5=r,g,b ...] [--list]
// Orthographic software render of a STEP model (occt-import-js), z-buffer, flat shading, 2x2 supersampling,
// silhouette/crease darkening, transparent background; PNG written through ImageMagick.
import occtimportjs from 'occt-import-js'
import { readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const [inFile, outFile] = args
const opt = (k: string, d?: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d }
const view = opt('view', 'top')!
const PX = +opt('px', '1600')!
const rot = (+opt('rot', '0')! * Math.PI) / 180
const overrides: [string, number[]][] = []
args.forEach((a, i) => { if (a === '--color') { const [k, v] = args[i + 1]!.split('='); overrides.push([k!, v!.split(',').map(Number)]) } })
const defColor = opt('default')?.split(',').map(Number)
// --band x:0:11.5=190,190,195 : colour triangles whose model-space centroid lies in [min, max] on that axis (later wins)
const bands: { a: number; lo: number; hi: number; c: number[] }[] = []
args.forEach((a, i) => { if (a === '--band') { const [k, v] = args[i + 1]!.split('='); const [ax, lo, hi] = k!.split(':'); bands.push({ a: 'xyz'.indexOf(ax!), lo: +lo!, hi: +hi!, c: v!.split(',').map(Number) }) } })
// --skip 0-25,69-72 : mesh index ranges left out of the render
const skip = new Set((opt('skip') ?? '').split(',').filter(Boolean).flatMap(r => {
  const [a, b] = r.split('-').map(Number); return Array.from({ length: (b ?? a!) - a! + 1 }, (_, k) => a! + k)
}))

const occt = await occtimportjs()
const res = occt.ReadStepFile(new Uint8Array(readFileSync(inFile!)), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.0005, angularDeflection: 0.2 })
if (!res.success) { console.error('read failed'); process.exit(1) }
const meshes = res.meshes as any[]

const project = (x: number, y: number, z: number): [number, number, number] => {
  let u: number, v: number, d: number
  switch (view) {
    case 'top': [u, v, d] = [x, y, z]; break
    case 'bottom': [u, v, d] = [x, -y, -z]; break
    case 'front': [u, v, d] = [x, z, -y]; break
    case 'back': [u, v, d] = [-x, z, y]; break
    case 'right': [u, v, d] = [y, z, x]; break
    case 'left': [u, v, d] = [-y, z, -x]; break
    default: throw new Error(`bad view ${view}`)
  }
  const c = Math.cos(rot), s = Math.sin(rot)
  return [u * c - v * s, u * s + v * c, d]
}

if (args.includes('--list')) {
  meshes.forEach((m, i) => {
    const p = m.attributes.position.array
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (let k = 0; k < p.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, p[k + a]); hi[a] = Math.max(hi[a]!, p[k + a]) }
    console.log(i, JSON.stringify(m.name), m.color?.map((c: number) => c.toFixed(2)).join(','), 'faces', m.brep_faces?.length, 'bbox', lo.map(n => n.toFixed(1)).join(','), '..', hi.map(n => n.toFixed(1)).join(','))
  })
}

// Projected triangles with colours.
type Tri = { p: number[]; c: number[]; id: number }
const tris: Tri[] = []
meshes.forEach((m, mi) => {
  if (skip.has(mi)) return
  const pos = m.attributes.position.array as number[], idx = m.index.array as number[]
  const ov = overrides.find(([k]) => k === String(mi) || (isNaN(+k) && String(m.name ?? '').toLowerCase().includes(k.toLowerCase())))
  const faceColor = (t: number) => {
    if (ov) return ov[1].map(x => x / 255)
    const f = (m.brep_faces ?? []).find((f: any) => t >= f.first && t <= f.last && f.color)
    return f?.color ?? m.color ?? (defColor ? defColor.map(x => x / 255) : [0.6, 0.6, 0.6])
  }
  for (let t = 0; t < idx.length / 3; t++) {
    const cen = [0, 1, 2].map(a => (pos[idx[t * 3]! * 3 + a]! + pos[idx[t * 3 + 1]! * 3 + a]! + pos[idx[t * 3 + 2]! * 3 + a]!) / 3)
    const band = bands.filter(b => cen[b.a]! >= b.lo && cen[b.a]! <= b.hi).pop()
    const p: number[] = []
    for (let k = 0; k < 3; k++) { const j = idx[t * 3 + k]! * 3; p.push(...project(pos[j]!, pos[j + 1]!, pos[j + 2]!)) }
    tris.push({ p, c: band ? band.c.map(x => x / 255) : faceColor(t), id: mi })
  }
})

let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity
for (const t of tris) for (let k = 0; k < 9; k += 3) { umin = Math.min(umin, t.p[k]!); umax = Math.max(umax, t.p[k]!); vmin = Math.min(vmin, t.p[k + 1]!); vmax = Math.max(vmax, t.p[k + 1]!) }
const SS = 2, margin = 0.03
const scale = (PX * SS * (1 - 2 * margin)) / Math.max(umax - umin, vmax - vmin)
const W = Math.ceil((umax - umin) * scale + 2 * margin * PX * SS), H = Math.ceil((vmax - vmin) * scale + 2 * margin * PX * SS)
const ox = margin * PX * SS, oy = margin * PX * SS
const depth = new Float32Array(W * H).fill(-Infinity)
const rgb = new Float32Array(W * H * 3)
const ids = new Int32Array(W * H).fill(-1)
const L = (() => { const l = [-0.35, 0.45, 1]; const n = Math.hypot(...l); return l.map(x => x / n) })()

for (const t of tris) {
  const xs = [0, 3, 6].map(k => (t.p[k]! - umin) * scale + ox), ys = [0, 3, 6].map(k => (vmax - t.p[k + 1]!) * scale + oy), zs = [2, 5, 8].map(k => t.p[k]!)
  // Face normal in view space (u right, v up, d toward viewer).
  const a = [t.p[3]! - t.p[0]!, t.p[4]! - t.p[1]!, t.p[5]! - t.p[2]!], b = [t.p[6]! - t.p[0]!, t.p[7]! - t.p[1]!, t.p[8]! - t.p[2]!]
  let n = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
  const nl = Math.hypot(...n) || 1; n = n.map(x => x / nl); if (n[2]! < 0) n = n.map(x => -x)
  const shade = 0.4 + 0.6 * Math.max(0, n[0]! * L[0]! + n[1]! * L[1]! + n[2]! * L[2]!)
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(W - 1, Math.ceil(Math.max(...xs)))
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)))
  const den = (ys[1]! - ys[2]!) * (xs[0]! - xs[2]!) + (xs[2]! - xs[1]!) * (ys[0]! - ys[2]!)
  if (Math.abs(den) < 1e-9) continue
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5
    const w0 = ((ys[1]! - ys[2]!) * (px - xs[2]!) + (xs[2]! - xs[1]!) * (py - ys[2]!)) / den
    const w1 = ((ys[2]! - ys[0]!) * (px - xs[2]!) + (xs[0]! - xs[2]!) * (py - ys[2]!)) / den
    const w2 = 1 - w0 - w1
    if (w0 < 0 || w1 < 0 || w2 < 0) continue
    const z = w0 * zs[0]! + w1 * zs[1]! + w2 * zs[2]!
    const i = y * W + x
    if (z <= depth[i]!) continue
    depth[i] = z; ids[i] = t.id
    rgb[i * 3] = t.c[0]! * shade; rgb[i * 3 + 1] = t.c[1]! * shade; rgb[i * 3 + 2] = t.c[2]! * shade
  }
}

// Darken silhouettes, body boundaries and depth steps.
const span = Math.max(umax - umin, vmax - vmin)
const out = new Uint8Array(W * H * 4)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x
  if (ids[i] < 0) continue
  let edge = false
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const xx = x + dx!, yy = y + dy!
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) { edge = true; continue }
    const j = yy * W + xx
    if (ids[j] !== ids[i] || Math.abs(depth[j]! - depth[i]!) > span * 0.004) edge = true
  }
  const k = edge ? 0.55 : 1
  out[i * 4] = Math.min(255, rgb[i * 3]! * 255 * k); out[i * 4 + 1] = Math.min(255, rgb[i * 3 + 1]! * 255 * k)
  out[i * 4 + 2] = Math.min(255, rgb[i * 3 + 2]! * 255 * k); out[i * 4 + 3] = 255
}
const raw = `${outFile}.rgba`
writeFileSync(raw, out)
const r = Bun.spawnSync(['magick', '-size', `${W}x${H}`, '-depth', '8', `rgba:${raw}`, '-resize', '50%', outFile!])
console.log(r.exitCode === 0 ? `wrote ${outFile} (${W / SS}x${H / SS}, ${tris.length} triangles, ${meshes.length} meshes)` : r.stderr.toString())
