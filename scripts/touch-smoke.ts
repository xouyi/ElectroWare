// Phone smoke run: headless Chromium with touch emulation, driven over the DevTools Protocol.
//   bun scripts/touch-smoke.ts <base URL | built site directory> <screenshot directory>
// A directory (`.output/public` after `bun run generate`) is served from here. Prints the touch measurements of the
// canvas, then fails (exit 1) when a phone layout check does.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [target, shots] = process.argv.slice(2)
if (!target || !shots) throw new Error('usage: bun scripts/touch-smoke.ts <url|dir> <screenshot dir>')
mkdirSync(shots, { recursive: true })

const server = /^https?:/.test(target) ? undefined : Bun.serve({
  port: 0,
  async fetch(req) {
    const path = decodeURIComponent(new URL(req.url).pathname)
    for (const p of [path, `${path}/index.html`, '/200.html', '/index.html']) {
      const file = Bun.file(join(target, p))
      if (await file.exists()) return new Response(file)
    }
    return new Response('not found', { status: 404 })
  },
})
const base = server ? `http://localhost:${server.port}` : target

const profile = mkdtempSync(join(tmpdir(), 'touch-smoke-'))
const downloads = join(profile, 'downloads')
const browser = Bun.spawn(['helium-browser', '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--use-angle=gl', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', 'about:blank'], { stdout: 'ignore', stderr: 'ignore' })

const sleep = (ms: number) => Bun.sleep(ms)
async function until<T>(get: () => T | Promise<T>, what: string, ms = 10_000): Promise<NonNullable<T>> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    try {
      const v = await get()
      if (v) return v as NonNullable<T>
    }
    catch { /* not there yet */ }
  }
  throw new Error(`timed out: ${what}`)
}

let ws: WebSocket
let seq = 0
const waiting = new Map<number, (m: { result?: any; error?: { message: string } }) => void>()
const errors: string[] = []
function send(method: string, params: object = {}): Promise<any> {
  const id = ++seq
  return new Promise((done, fail) => {
    waiting.set(id, m => (m.error ? fail(new Error(`${method}: ${m.error.message}`)) : done(m.result)))
    ws.send(JSON.stringify({ id, method, params }))
  })
}
async function js<T = any>(expression: string): Promise<T> {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}

// ---- input
type P = { x: number; y: number }
const touch = (type: string, ...points: P[]) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) })
async function tap(p: P) {
  await touch('touchStart', p)
  await sleep(40)
  await touch('touchEnd')
  await sleep(350)
}
const mix = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
async function drag(a: P, b: P, steps = 12) {
  await touch('touchStart', a)
  for (let i = 1; i <= steps; i++) {
    await sleep(16)
    await touch('touchMove', mix(a, b, i / steps))
  }
  await touch('touchEnd')
  await sleep(450)
}
async function pinch(a: P, a2: P, b: P, b2: P) {
  await touch('touchStart', a)
  await sleep(30)
  await touch('touchStart', a, b)
  for (let i = 1; i <= 12; i++) {
    await sleep(16)
    await touch('touchMove', mix(a, a2, i / 12), mix(b, b2, i / 12))
  }
  await touch('touchEnd')
  await sleep(450)
}
async function hold(p: P, ms: number) {
  await touch('touchStart', p)
  await sleep(ms)
  await touch('touchEnd')
  await sleep(400)
}
async function key(k: string) {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: k === 'Escape' ? 27 : 0 })
  await sleep(200)
}

// ---- page
/** Centre of the first shown element matching the selector whose text or label starts with `text`. */
const where = (selector: string, text = '') => js<P | null>(`(() => {
  for (const e of document.querySelectorAll(${JSON.stringify(selector)})) {
    const t = ${JSON.stringify(text)}
    if (!e.getBoundingClientRect().width || !e.getBoundingClientRect().height) continue
    if (t && ![e.textContent, e.getAttribute('aria-label'), e.getAttribute('title')].some(s => s?.trim().startsWith(t))) continue
    // A tile further down a scrolling panel: brought into view, as a finger would.
    e.scrollIntoView({ block: 'nearest' })
    const r = e.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  return null
})()`)
const press = async (selector: string, text = '') => tap(await until(() => where(selector, text), `${selector} ${text}`))
const rail = (name: 'Parts' | 'Selection' | 'Findings') => press(`nav button[aria-label="${name}"]`)
const closePanel = () => press('[data-slot=sheet-content] button[aria-label="Close"]')
const menu = async (...path: string[]) => {
  await press('button[aria-label="Menu"]')
  for (const item of path) await press('[role=menuitem]', item)
}
const project = () => js<any>(`JSON.parse(localStorage.getItem('electroware:project') ?? 'null') ?? { nodes: [], wires: [] }`)
const view = () => js<{ x: number; y: number; zoom: number }>(`(() => {
  const m = new DOMMatrix(getComputedStyle(document.querySelector('.vue-flow__transformationpane')).transform)
  return { x: Math.round(m.e), y: Math.round(m.f), zoom: Math.round(m.a * 100) / 100 }
})()`)
async function shot(name: string) {
  await sleep(350)
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(shots!, `${name}.png`), Buffer.from(data, 'base64'))
}
async function screen(width: number, height: number, phone = true) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 1.5 : 1, mobile: phone })
  await send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: 5 })
  await sleep(600)
}
async function open() {
  // The first load of a new profile can hang (Helium's content blocker is still starting): ask again.
  for (let attempt = 1; ; attempt++) {
    await send('Page.navigate', { url: `${base}/sim` })
    try {
      await until(() => js(`document.querySelector('.vue-flow__pane, ol, [data-slot=empty]') && document.readyState === 'complete'`), 'the editor')
      break
    }
    catch (e) { if (attempt === 4) throw e }
  }
  await sleep(800)
}
async function fresh() {
  await open()
  await js(`localStorage.clear(); localStorage.setItem('electroware:settings', '{"lang":"en","unit":"metric"}')`)
  await open()
}
/** Pins of a node, as screen points. */
const pins = (node: string) => js<(P & { id: string })[]>(`[...document.querySelectorAll('.vue-flow__node[data-id="${node}"] .vue-flow__handle')].map((e) => {
  const r = e.getBoundingClientRect()
  return { id: e.dataset.handleid, x: r.x + r.width / 2, y: r.y + r.height / 2 }
})`)
const nodeAt = (id: string) => js<P & { w: number; h: number }>(`(() => { const r = document.querySelector('.vue-flow__node[data-id="${id}"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } })()`)
/** A point of the bare canvas, searched from the right edge leftwards. */
const bare = () => js<P>(`(() => {
  const r = document.querySelector('.vue-flow__pane').getBoundingClientRect()
  for (let x = r.right - 40; x > r.left; x -= 30) for (let y = r.top + 30; y < r.bottom - 60; y += 30) {
    if ([[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.classList.contains('vue-flow__pane'))) return { x, y }
  }
  return null
})()`)

// ---- measurements (they record, they do not fail the run)
const rows: [string, string, string, string][] = []
async function measure(size: string, row: string, fn: () => Promise<[boolean | 'partly', string]>) {
  try {
    const [ok, note] = await fn()
    rows.push([size, row, ok === 'partly' ? 'partly' : ok ? 'works' : 'broken', note])
  }
  catch (e) { rows.push([size, row, 'broken', `error: ${(e as Error).message}`]) }
  // Leave nothing open or half-drawn for the next row.
  await touch('touchCancel').catch(() => {})
  for (let i = 0; i < 2; i++) await key('Escape')
}

async function spike(width: number, height: number) {
  const size = `${width}x${height}`
  await screen(width, height)
  await fresh()

  await measure(size, 'tap a palette tile', async () => {
    await rail('Parts')
    await press('[data-slot=sheet-content] button[draggable]', '12V battery')
    await press('[data-slot=sheet-content] button[draggable]', 'Main breaker')
    const open = await where('[data-slot=sheet-content]')
    await shot(`${size}-parts-after-adding`)
    await closePanel()
    const n = (await project()).nodes.length
    return [n === 2, `${n} of 2 parts added; the panel ${open ? 'stays open over the canvas' : 'closes'}`]
  })
  await press('button', 'Fit')

  const wire = async (label: string) => {
    const [a, b] = (await project()).nodes
    const from = (await pins(a.id))[0]!
    const zoom = (await view()).zoom
    for (const to of await pins(b.id)) {
      await tap(from)
      await tap(to)
      if ((await project()).wires.length) return [true, `${label}, zoom ${zoom}: pin then pin makes a wire`] as [boolean, string]
      await key('Escape')
    }
    return [false, `${label}, zoom ${zoom}: no wire from any pin pair`] as [boolean, string]
  }
  await measure(size, 'tap pin, tap pin', () => wire('fitted'))
  await measure(size, 'tap pin, tap pin, zoomed out', async () => {
    await press('button[aria-label="Undo (Ctrl+Z)"]')
    for (let i = 0; i < 3; i++) await press('button[aria-label="Zoom out"]')
    return wire('zoomed out')
  })
  await press('button', 'Fit')

  await measure(size, 'tap empty canvas while drawing adds a corner', async () => {
    const [a] = (await project()).nodes
    await tap((await pins(a.id)).at(-1)!)
    await tap(await bare())
    const n = await js<number>(`document.querySelectorAll('.vue-flow__transformationpane svg[data-export-skip] > rect[fill="var(--elf-primary)"]').length`)
    await shot(`${size}-drawing`)
    return [n > 0, n ? 'a corner appears where tapped (cancelling needs Esc)' : 'no corner']
  })

  await measure(size, 'one-finger pan', async () => {
    const before = await view(), p = await bare()
    await drag(p, { x: p.x - 80, y: p.y + 30 })
    const after = await view()
    return [after.x !== before.x || after.y !== before.y, `view moved ${after.x - before.x}, ${after.y - before.y} px for a -80, 30 drag`]
  })
  await press('button', 'Fit')

  await measure(size, 'pinch zoom on empty canvas', async () => {
    const before = await view(), p = await bare()
    await pinch({ x: p.x - 20, y: p.y }, { x: p.x - 90, y: p.y }, { x: p.x + 10, y: p.y }, { x: p.x + 30, y: p.y })
    const after = await view()
    return [after.zoom > before.zoom, `zoom ${before.zoom} -> ${after.zoom}`]
  })
  await press('button', 'Fit')

  await measure(size, 'pinch starting on a part', async () => {
    const [a] = (await project()).nodes
    const before = await view(), at = await nodeAt(a.id), p = await bare()
    await pinch(at, { x: at.x - 50, y: at.y }, p, { x: p.x + 30, y: p.y })
    const after = await view(), moved = (await project()).nodes[0]
    const zoomed = after.zoom !== before.zoom, dragged = moved.x !== a.x || moved.y !== a.y
    return [zoomed && !dragged ? true : zoomed ? 'partly' : false, `zoom ${before.zoom} -> ${after.zoom}; part ${dragged ? `moved ${moved.x - a.x}, ${moved.y - a.y} cells` : 'stayed'}`]
  })
  await press('button', 'Fit')

  await measure(size, 'drag a part', async () => {
    const [a] = (await project()).nodes
    const at = await nodeAt(a.id)
    // Grab below the middle: the pins sit on the edges.
    await drag(at, { x: at.x, y: at.y + 60 })
    const moved = (await project()).nodes[0]
    return [moved.y !== a.y, `part moved ${moved.x - a.x}, ${moved.y - a.y} cells for a 60 px drag`]
  })
  await press('button', 'Fit')

  await measure(size, 'arm and draw a zone', async () => {
    const p = await bare()
    await rail('Parts')
    await press('[data-slot=sheet-content] button', 'Swerve')
    const stayed = await where('[data-slot=sheet-content]')
    if (stayed) await closePanel()
    const armed = await js<boolean>(`document.body.textContent.includes('Drag on the canvas to draw')`)
    await js(`window.__cancelled = 0; addEventListener('pointercancel', () => window.__cancelled++, { capture: true, once: true })`)
    await drag(p, { x: p.x - 120, y: p.y + 90 })
    const z = (await project()).zones?.[0]
    const cancelled = await js<number>('window.__cancelled')
    await shot(`${size}-zone`)
    return [!z ? false : stayed ? 'partly' : true, `${z ? `zone ${z.w}x${z.h} drawn` : `no zone (armed ${armed ? 'yes' : 'no'}${cancelled ? ', the browser cancelled the drag as a page gesture' : ''})`}${stayed ? '; the panel has to be closed by hand after arming' : ''}`]
  })

  await measure(size, 'long-press opens the context menu', async () => {
    const [a] = (await project()).nodes
    const tried: string[] = []
    let onPart = false
    for (const [where, at] of [['part', await nodeAt(a.id)], ['empty canvas', await bare()]] as const) {
      await touch('touchStart', at)
      await sleep(1100)
      const held = await js<number>(`document.querySelectorAll('[role=menu] [role=menuitem]').length`)
      await shot(`${size}-long-press-${where.replace(' ', '-')}`)
      await touch('touchEnd')
      await sleep(500)
      const left = await js<number>(`document.querySelectorAll('[role=menu] [role=menuitem]').length`)
      tried.push(`${where}: ${held ? `menu with ${held} items${left ? '' : ', gone on release'}` : left ? 'menu only after release' : 'no menu'}`)
      if (where === 'part') onPart = held > 0 && left > 0
      await key('Escape')
    }
    const after = (await project()).nodes[0]
    return [onPart, `${tried.join('; ')}${after.x !== a.x || after.y !== a.y ? '; the part moved too' : ''}`]
  })

  await measure(size, 'typing in an inspector field', async () => {
    const [a] = (await project()).nodes
    await tap(await nodeAt(a.id))
    await rail('Selection')
    await shot(`${size}-selection`)
    await press('[data-slot=sheet-content] input')
    await js(`document.activeElement.select?.()`)
    await send('Input.insertText', { text: 'Typed' })
    await js(`document.activeElement.blur()`)
    await sleep(600)
    const label = (await project()).nodes[0].label
    await closePanel()
    return [label === 'Typed', label === 'Typed' ? 'the text is saved (keyboard cover not testable here)' : `label is ${JSON.stringify(label)}`]
  })

  await measure(size, 'double-tap a virtual-wire tag', async () => {
    await menu('Examples', 'Virtual-wire robot')
    await sleep(900)
    // Tags show from a certain zoom on: zoom in until one is on screen.
    const findTag = () => js<P | null>(`(() => {
      for (const e of document.querySelectorAll('.sim-vtag rect:first-child')) {
        const r = e.getBoundingClientRect(), p = { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        if (r.width && document.elementFromPoint(p.x, p.y) === e) return p
      }
      return null
    })()`)
    let tag = await findTag()
    for (let i = 0; i < 10 && !tag; i++) {
      await press('button[aria-label="Zoom in"]')
      tag = await findTag()
    }
    if (!tag) return [false, `no tag on screen at zoom ${(await view()).zoom}`]
    const before = await view()
    await touch('touchStart', tag); await touch('touchEnd'); await sleep(90); await tap(tag)
    await sleep(600)
    const after = await view()
    return [after.x !== before.x || after.y !== before.y, `view ${JSON.stringify(before)} -> ${JSON.stringify(after)}`]
  })

  await measure(size, 'PNG export', async () => {
    rmSync(downloads, { recursive: true, force: true })
    mkdirSync(downloads)
    await menu('Export', 'PNG')
    const file = await until(() => readdirSync(downloads).find(f => f.endsWith('.png')), 'the PNG', 20_000)
    return [true, `${file} downloaded`]
  })

  await measure(size, 'frame time dragging on the competition example', async () => {
    await menu('Examples', 'Systemcore competition robot')
    await sleep(2500)
    const p = await project()
    const [id, at] = await js<[string, P]>(`(() => {
      const main = document.querySelector('.vue-flow').getBoundingClientRect()
      for (const n of document.querySelectorAll('.vue-flow__node')) {
        const r = n.getBoundingClientRect(), q = { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        if (q.x > main.left + 100 && q.x < main.right - 100 && n.contains(document.elementFromPoint(q.x, q.y))) return [n.dataset.id, q]
      }
    })()`)
    await js(`window.__frames = []; (function f(t) { window.__frames?.push(t); if (window.__frames) requestAnimationFrame(f) })(performance.now())`)
    await touch('touchStart', at)
    for (let i = 1; i <= 90; i++) {
      await touch('touchMove', { x: at.x + 60 * Math.sin(i / 10), y: at.y + 30 * Math.sin(i / 7) })
      await sleep(16)
    }
    const d = await js<number[]>(`(() => { const f = window.__frames; window.__frames = undefined; return f.slice(1).map((t, i) => t - f[i]).sort((a, b) => a - b) })()`)
    await touch('touchEnd')
    await sleep(500)
    const n = p.nodes.find((x: any) => x.id === id), m = (await project()).nodes.find((x: any) => x.id === id)
    const moved = n.x !== m.x || n.y !== m.y
    await shot(`${size}-competition`)
    return [moved ? (d[d.length >> 1]! <= 34 ? true : 'partly') : false, `median ${d[d.length >> 1]!.toFixed(1)} ms, p95 ${d[Math.floor(d.length * 0.95)]!.toFixed(1)} ms over ${d.length} frames; part ${moved ? 'moved' : 'did not move'} (headless on a desktop GPU, not a phone)`]
  })
}

// ---- layout checks (these fail the run)
const failures: string[] = []
function check(ok: boolean, what: string) {
  if (!ok) failures.push(what)
}
/** Controls outside the viewport and outside any box that scrolls. */
const lost = () => js<string[]>(`(() => {
  const out = []
  const top = document.querySelector('[data-slot=sheet-content]') ?? document.querySelector('[role=menu]')?.parentElement ?? document.body
  for (const e of top.querySelectorAll('button, input, [role=menuitem]')) {
    const r = e.getBoundingClientRect()
    if (!r.width || !r.height || e.closest('.vue-flow__node, .sr-only')) continue
    let scrolls = false
    for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflow + getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) scrolls = true
    if (!scrolls && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push((e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30))
  }
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) out.push('the page scrolls')
  return out
})()`)
async function view1(name: string) {
  await sleep(400)
  const bad = await lost()
  check(!bad.length, `${name}: out of reach: ${bad.join(', ')}`)
  await shot(name)
}

async function layout(width: number, height: number) {
  const size = `${width}x${height}`
  await screen(width, height)
  await fresh()
  await view1(`${size}-empty`)
  await menu('Examples', 'Swerve chassis')
  await sleep(1500)
  await view1(`${size}-canvas`)
  for (const name of ['Parts', 'Selection', 'Findings'] as const) {
    await rail(name)
    await view1(`${size}-panel-${name.toLowerCase()}`)
    await closePanel()
  }
  await press('button', 'Check')
  await view1(`${size}-check`)
  await closePanel()
  await menu()
  await view1(`${size}-menu`)
  for (const item of ['File', 'Examples', 'Export']) {
    await press('[role=menuitem]', item)
    await view1(`${size}-menu-${item.toLowerCase().replace(' ', '-')}`)
    await key('ArrowLeft')
  }
  await key('Escape')
  await menu('Settings')
  await view1(`${size}-settings`)
  await key('Escape')
  for (const full of ['Guide', 'Connections']) {
    await menu(full)
    await view1(`${size}-${full.toLowerCase()}`)
    // The guide's list must keep room between its header and buttons.
    if (full === 'Guide') check(await js<number>(`document.querySelector('[data-current]').parentElement.parentElement.clientHeight`) >= 120, `${size} guide: the list is squeezed away`)
    await press('button[aria-label="Back to the canvas"]')
  }
}

async function rotation() {
  await screen(852, 350)
  await fresh()
  await menu('Examples', 'Swerve chassis')
  await sleep(1500)
  const [a] = (await project()).nodes
  await tap(await nodeAt(a.id))
  const selected = () => js<string | undefined>(`document.querySelector('.vue-flow__node.selected')?.dataset.id`)
  check(await selected() === a.id, 'rotate: tapping a part did not select it')
  const before = JSON.stringify(await project())
  await screen(350, 852)
  check(await js<boolean>(`document.body.textContent.includes('Turn the phone sideways to edit.')`), 'rotate: no banner in portrait')
  await view1('350x852-portrait')
  await screen(852, 350)
  await sleep(800)
  check(JSON.stringify(await project()) === before, 'rotate: the project changed')
  check(await selected() === a.id, 'rotate: the selection was lost')
  check(await js<number>(`document.querySelectorAll('.vue-flow__node').length`) === JSON.parse(before).nodes.length, 'rotate: the canvas lost parts')
  await view1('852x350-after-rotate')
  // Printing from the compact menu still builds the print sheet with the diagram.
  await js(`window.print = () => { window.__printed = !!document.querySelector('#print-sheet img') }`)
  await menu('Export', 'Diagram and guide')
  await until(() => js('window.__printed'), 'the print sheet')
}

async function desktop() {
  await screen(1440, 900, false)
  await fresh()
  check(!(await where('nav button[aria-label="Parts"]')), 'desktop: the phone rail is shown')
  await shot('1440x900-empty')
  await js(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Open example: Swerve')).click()`)
  await sleep(2000)
  await shot('1440x900-desktop')
}

try {
  const [port] = (await until(() => readFileSync(join(profile, 'DevToolsActivePort'), 'utf8'), 'the browser')).split('\n')
  const page = await until(async () => ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as any[]).find(t => t.type === 'page'), 'a page')
  ws = new WebSocket(page.webSocketDebuggerUrl)
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data))
    if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id) }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    else if (m.method === 'Page.javascriptDialogOpening') void send('Page.handleJavaScriptDialog', { accept: true })
  }
  await new Promise((done, fail) => { ws.onopen = done; ws.onerror = fail })
  await send('Page.enable')
  await send('Runtime.enable')
  mkdirSync(downloads)
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })

  const step = async (name: string, fn: () => Promise<void>) => {
    try { await fn() } catch (e) { failures.push(`${name}: ${(e as Error).message}`); await shot(`fail-${name}`) }
  }
  if (!process.env.SKIP_SPIKE) for (const [w, h] of [[852, 350], [667, 330]] as const) await step(`spike ${w}x${h}`, () => spike(w, h))
  for (const [w, h] of [[640, 320], [667, 330], [852, 350], [915, 370]] as const) await step(`layout ${w}x${h}`, () => layout(w, h))
  await step('rotation', rotation)
  await step('desktop', desktop)
}
finally {
  browser.kill()
  await browser.exited
  server?.stop(true)
  rmSync(profile, { recursive: true, force: true })
}

if (rows.length) console.log(`\n| size | row | result | note |\n|---|---|---|---|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`)
if (errors.length) console.log(`\nPage errors:\n${[...new Set(errors)].join('\n')}`)
console.log(failures.length ? `\nFAILED:\n${failures.join('\n')}` : '\nLayout checks passed.')
process.exit(failures.length ? 1 : 0)
