// Regenerates everything under public/landing from the running app: `bun scripts/landing/capture.mjs [name…]`.
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { $ } from 'bun'
import { open } from './cdp.mjs'

const OUT = `${import.meta.dir}/../../public/landing`
const TMP = process.env.TMP_DIR ?? mkdtempSync(`${tmpdir()}/electroware-landing-`)
mkdirSync(`${OUT}/parts`, { recursive: true })
mkdirSync(TMP, { recursive: true })
const only = process.argv.slice(2)
const LANGS = ['tr', 'en']
const THEMES = [['nova', 'dark'], ['bloomelf', 'light']]
const CELL = 16
const HEADER = 48, PALETTE = 256, INSPECTOR = 320

// The example projects, bundled for the page: the built app exports nothing.
const entry = `${TMP}/fixtures-entry.ts`
await Bun.write(entry, ['fixtures', 'guideSchematics', 'systemcoreFixtures'].map((f, i) => `import * as f${i} from '${import.meta.dir}/../../shared/engine/${f}'`).join('\n') + '\nObject.assign(window, { __fixtures: { ...f0, ...f1, ...f2 } })')
const FIXTURES = await (await Bun.build({ entrypoints: [entry], format: 'iife' })).outputs[0].text()

// Handles on the running app, and the overlays that would only add noise hidden. A project is loaded the way another
// tab's save arrives, which leaves the view where it is.
const SETUP = `
window.__project = () => JSON.parse(localStorage.getItem('electroware:project'))
window.__load = p => { const v = JSON.stringify(p); localStorage.setItem('electroware:project', v); dispatchEvent(new StorageEvent('storage', { key: 'electroware:project', newValue: v })) }
window.__vf = document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$vueFlowStorage.flows.get('sim')
window.__btn = (...t) => [...document.querySelectorAll('button')].find(b => t.includes(b.textContent.trim()))
window.__item = (...t) => [...document.querySelectorAll('[role=menuitem]')].find(b => t.some(x => b.textContent.trim().startsWith(x)))
window.__mid = el => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
window.__pin = (n, p) => __mid(document.querySelector('.vue-flow__node[data-id="' + n + '"] [data-handleid="' + p + '"]'))
document.head.insertAdjacentHTML('beforeend', '<style>[data-slot=toast],.vue-flow__minimap,[data-export-skip].bottom-2{display:none!important}</style>')
`
const CURSOR = `document.body.insertAdjacentHTML('beforeend', '<svg id="cur" width="26" height="26" viewBox="0 0 22 22" style="position:fixed;left:-50px;top:0;z-index:99999;pointer-events:none"><path d="M2 1v17l5-4 3 7 4-2-3-6h7z" fill="#fff" stroke="#000" stroke-width="1.5"/></svg>'); addEventListener('pointermove', e => { const c = document.getElementById('cur'); c.style.left = e.clientX - 2 + 'px'; c.style.top = e.clientY - 1 + 'px' }, true)`

/**
 * A canvas of `w` x `h` px (plus side panels and header) with `project` on it, showing the grid-cell box `view` = [x, y, w, h].
 * `plain`: a picture of the diagram alone, without the legend and the buttons laid over the canvas.
 */
async function session({ w, h, lang = 'en', theme = 'nova', project, view, plain }) {
  const b = await open({ w: w + PALETTE + INSPECTOR, h: h + HEADER, dpr: 2, lang, theme })
  for (let i = 0; i < 60 && !await b.js(`!!document.querySelector('.vue-flow__pane')`); i++) await b.sleep(500)
  await b.js(FIXTURES)
  await b.js(SETUP)
  if (plain) await b.js(`document.head.insertAdjacentHTML('beforeend', '<style>[data-overlay]{display:none!important}</style>')`)
  b.load = async (expr, ms = 900) => { await b.js(`__load(${expr})`); await b.sleep(ms) }
  // A click on empty canvas, sent to the pane itself so the drawn pointer stays where it is.
  b.deselect = () => b.js(`document.querySelector('.vue-flow__pane').click()`)
  b.view = async ([x, y, cw, ch], ms = 500) => { await b.js(`await __vf.fitBounds({ x: ${x * CELL}, y: ${y * CELL}, width: ${cw * CELL}, height: ${ch * CELL} }, { padding: 0 })`); await b.sleep(ms) }
  if (project) await b.load(project, 2500)
  if (view) await b.view(view)
  return b
}

/** Collects frames with their own durations and encodes them as webm + mp4 + a poster (`poster`: a frame index, -1 = last). */
function recorder(name, b, clip, { width = 1120, poster = -1 } = {}) {
  const frames = []
  return {
    async add(seconds) {
      const file = `${TMP}/${name}-${String(frames.length).padStart(4, '0')}.png`
      await b.shot(file, { clip })
      frames.push([file, seconds])
    },
    async save() {
      const list = `${TMP}/${name}.txt`
      await Bun.write(list, [...frames, frames.at(-1)].map(([f, s]) => `file '${f}'\nduration ${s}`).join('\n'))
      const vf = `fps=24,scale=${width}:-2:flags=lanczos,format=yuv420p`
      await $`ffmpeg -y -v error -f concat -safe 0 -i ${list} -vf ${vf} -c:v libvpx-vp9 -crf 52 -b:v 0 -deadline good -cpu-used 2 -row-mt 1 -tile-columns 2 -an ${OUT}/${name}.webm`
      await $`ffmpeg -y -v error -f concat -safe 0 -i ${list} -vf ${vf} -c:v libx264 -crf 32 -preset slow -movflags +faststart -an ${OUT}/${name}.mp4`
      await $`magick ${frames.at(poster)[0]} -resize ${width}x -quality 78 ${OUT}/${name}.webp`
    },
  }
}
const still = async (b, name, clip) => {
  await b.shot(`${TMP}/${name}.png`, { clip })
  await $`magick ${TMP}/${name}.png -quality 78 ${OUT}/${name}.webp`
}
/** Moves the pointer in a straight line, one frame per step; `held` while a button is down. */
async function glide(b, r, from, to, { steps = 9, held = false } = {}) {
  for (let i = 1; i <= steps; i++) {
    const k = (1 - Math.cos(Math.PI * i / steps)) / 2
    await b.move(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, held ? { button: 'left', buttons: 1 } : {})
    await b.sleep(40)
    await r.add(1 / 18)
  }
  return to
}

const jobs = {
  // The kitbot example: parts on the canvas, then its real wires one by one. No interface text, so one clip per theme.
  async hero() {
    for (const [theme, mode] of THEMES) {
      const b = await session({ w: 960, h: 640, theme, project: `__fixtures.kitbotRobot('en')`, view: [0.5, -4, 96, 64], plain: true })
      const r = recorder(`hero-${mode}`, b, [PALETTE, HEADER, 960, 640], { width: 1600 })
      await b.js(`window.__full = __project()`)
      const order = await b.js(`(() => {
        const has = (w, ...ids) => ids.includes(w.from[0]) && ids.includes(w.to[0])
        const rank = w => has(w, 'bat', 'brk', 'pdh') ? 0 : has(w, 'pdh', 'rio', 'radio', 'rsl') && !/can/.test(w.from[1]) ? 1 : /can/.test(w.from[1] + w.to[1]) ? 4 : /neo/.test(w.to[0] + w.from[0]) ? 3 : 2
        return __full.wires.map(w => [w.id, rank(w)]).sort((a, b) => a[1] - b[1]).map(x => x[0]) })()`)
      const show = n => b.js(`__load({ ...__full, wires: __full.wires.filter(w => ${JSON.stringify(order)}.slice(0, ${n}).includes(w.id)) })`)
      await show(0); await b.sleep(700); await r.add(0.9)
      for (let n = 1; n <= order.length; n++) { await show(n); await b.sleep(450); await r.add(n <= 3 ? 0.45 : 0.13) }
      await b.sleep(800); await r.add(4)
      await r.save(); b.close()
    }
  },
  // A part is clicked in the list, lands on the canvas and is dragged into place.
  async place() {
    for (const lang of LANGS) for (const [theme, mode] of THEMES) {
      const b = await session({ w: 448, h: 480, lang, theme, project: `({ ...__fixtures.kitbotRobot('${lang}'), nodes: [], wires: [] })`, view: [0, 0, 56, 60] })
      await b.js(CURSOR)
      const r = recorder(`place-${lang}-${mode}`, b, [0, HEADER, 704, 480])
      const at = [PALETTE + 230, HEADER + 300]
      await b.move(...at); await r.add(0.6)
      let p = at
      for (const [id, x, y] of [['battery', 3, 45], ['main_breaker', 32, 44], ['pdh', 38, 9], ['systemcore', 7, 12]]) {
        const from = await b.js(`(() => { const el = document.querySelector('aside button img[src$="/${id}.webp"]').closest('button'); el.scrollIntoView({ block: 'nearest' }); return __mid(el) })()`)
        p = await glide(b, r, p, from, { steps: 8 })
        await b.click(...p); await b.sleep(250)
        await b.view([0, 0, 56, 60]) // the first part moves the canvas
        await r.add(0.35)
        const node = await b.js(`(() => { const n = __project().nodes.at(-1); const r = document.querySelector('.vue-flow__node[data-id="' + n.id + '"]').getBoundingClientRect(); return { id: n.id, x: r.x, y: r.y, w: r.width, h: r.height } })()`)
        const grab = [node.x + node.w / 2, node.y + node.h / 2]
        p = await glide(b, r, p, grab, { steps: 7 })
        const z = 448 / (56 * CELL)
        const to = [PALETTE + x * CELL * z + node.w / 2, HEADER + y * CELL * z + node.h / 2]
        await b.down(...p)
        p = await glide(b, r, p, to, { steps: 8, held: true })
        await b.up(...p); await b.sleep(200); await r.add(0.25)
      }
      await b.deselect(); await b.sleep(300); await r.add(1.8)
      await r.save(); b.close()
    }
  },
  // The main power path drawn pin by pin: battery to breaker, breaker to PDH, battery to PDH.
  async wire() {
    for (const lang of LANGS) for (const [theme, mode] of THEMES) {
      const b = await session({ w: 704, h: 480, lang, theme, project: `({ ...__fixtures.kitbotRobot('${lang}'), wires: [] })`, view: [2, 20, 56, 38.2] })
      await b.js(CURSOR)
      const r = recorder(`wire-${lang}-${mode}`, b, [PALETTE, HEADER, 704, 480])
      let p = [PALETTE + 420, HEADER + 160]
      await b.move(...p); await r.add(0.7)
      const pin = (n, q) => b.js(`__pin('${n}', '${q}')`)
      const draw = async (a, z, corners) => {
        const s = await pin(...a), t = await pin(...z)
        p = await glide(b, r, p, s, { steps: 7 }); await r.add(0.25)
        await b.click(...s)
        for (const c of corners(s, t)) { p = await glide(b, r, p, c); await b.click(...c); await r.add(0.12) }
        p = await glide(b, r, p, t); await b.sleep(150); await r.add(0.3)
        await b.click(...t); await b.sleep(400); await r.add(0.45)
      }
      await draw(['bat', 'pos'], ['brk', 'batt'], (s, t) => [[s[0] + 24, s[1]], [s[0] + 24, t[1] - 24], [t[0], t[1] - 24]])
      await draw(['brk', 'aux'], ['pdh', 'main_pos'], (s, t) => [[s[0], s[1] + 26], [t[0], s[1] + 26]])
      await draw(['bat', 'neg'], ['pdh', 'main_neg'], (s, t) => [[s[0] + 14, s[1]], [s[0] + 14, s[1] + 40], [t[0], s[1] + 40]])
      await b.deselect(); await b.move(PALETTE + 640, HEADER + 420); await b.sleep(400); await r.add(2)
      await r.save(); b.close()
    }
  },
  // A robot with three real mistakes: the list of findings, a click on each, then the corrected circuit.
  async check() {
    for (const lang of LANGS) for (const [theme, mode] of THEMES) {
      const b = await session({ w: 448, h: 652, lang, theme, project: `(() => { const p = __fixtures.referenceRobot('${lang}')
        const slots = p.nodes.find(x => x.id === 'pdh').slots
        slots.ch20 = 15; delete slots.ch01
        // 18 AWG on the controller's feed, so the 15 A fuse is the only thing wrong there.
        p.wires = p.wires.filter(w => !(w.from[0] === 'rsl' && w.to[0] === 'rsl')).map(w => (/^ch20_/.test(w.from[1]) || /^ch20_/.test(w.to[1]) ? { ...w, awg: 18 } : w))
        return p })()` })
      await b.js(CURSOR)
      const clip = [320, HEADER + 172, 704, 480]
      const r = recorder(`check-${lang}-${mode}`, b, clip, { poster: 14 })
      await b.view([-16, -81, 116, 169]); await r.add(0.8)
      await b.js(`__btn('Doğrula', 'Check').click()`); await b.sleep(700); await r.add(1.2)
      let p = [700, 480]
      for (let i = 0; i < 3; i++) {
        const at = await b.js(`(() => { const x = [...document.querySelectorAll('aside section li button:not([disabled])')][${i}]; if (!x) return; x.scrollIntoView({ block: 'nearest' }); return __mid(x) })()`)
        if (!at) break
        p = await glide(b, r, p, at, { steps: 8 })
        await b.click(...p)
        for (let k = 0; k < 4; k++) { await b.sleep(70); await r.add(0.08) }
        await b.sleep(500); await r.add(1.4)
      }
      await r.save(); b.close()
    }
  },
  // The guide of the swerve example, walked item by item with the Next button.
  async guide() {
    for (const lang of LANGS) for (const [theme, mode] of THEMES) {
      const b = await session({ w: 448, h: 524, lang, theme, project: `__fixtures.swerveRobot('${lang}')` })
      await b.js(`__btn('Rehber', 'Guide').click()`); await b.sleep(1200)
      await b.js(CURSOR)
      const next = await b.js(`__mid(__btn('Sonraki', 'Next'))`)
      // Start where the wiring starts: the parts are already bolted down.
      for (let i = 0; i < 40 && !await b.js(`!!document.querySelector('[data-current] .border-2')`); i++) { await b.js(`__btn('Sonraki', 'Next').click()`); await b.sleep(60) }
      await b.move(...next); await b.sleep(1200)
      const r = recorder(`guide-${lang}-${mode}`, b, [PALETTE, HEADER, 768, 524], { poster: 0 })
      await r.add(1.6)
      for (let i = 0; i < 4; i++) {
        await b.down(...next); await b.up(...next)
        for (let k = 0; k < 7; k++) { await b.sleep(20); await r.add(0.07) }
        await b.sleep(300); await r.add(1.7)
      }
      await r.save(); b.close()
    }
  },
  // A phone: the swerve example's guide held upright, a few items in, and the editor held sideways with the kitbot.
  async phone() {
    for (const lang of LANGS) for (const [theme, mode] of THEMES) {
      const openPhone = async (w, h, example) => {
        const b = await open({ w, h, dpr: 2, lang, theme, mobile: true })
        await b.send('Emulation.setTouchEmulationEnabled', { enabled: true })
        await b.js(FIXTURES)
        await b.js(`localStorage.setItem('electroware:project', JSON.stringify(__fixtures.${example}('${lang}')))`)
        await b.goto('/sim', 4500)
        return b
      }
      let b = await openPhone(390, 844, 'swerveRobot')
      await b.js(`window.__btn = (...t) => [...document.querySelectorAll('button')].find(b => t.includes(b.textContent.trim()))`)
      for (let i = 0; i < 40 && !await b.js(`!!document.querySelector('[data-current] .border-2')`); i++) { await b.js(`__btn('Sonraki', 'Next').click()`); await b.sleep(80) }
      for (let i = 0; i < 2; i++) { await b.js(`document.querySelector('[data-current] [role=checkbox]').click()`); await b.sleep(700) }
      await b.sleep(900); await still(b, `phone-${lang}-${mode}`); b.close()
      b = await openPhone(852, 393, 'kitbotRobot')
      await b.js(`[...document.querySelectorAll('button')].find(b => ['Sığdır', 'Fit'].includes(b.textContent.trim())).click()`)
      await b.sleep(1500); await still(b, `phone-wide-${lang}-${mode}`); b.close()
    }
  },
  async stills() {
    for (const lang of LANGS) for (const [theme, mode] of THEMES) {
      const name = n => `${n}-${lang}-${mode}`
      // The File menu, down to "Share".
      let b = await session({ w: 864, h: 640, lang, theme, project: `__fixtures.swerveRobot('${lang}')`, view: [-2, 4, 137, 92] })
      await b.click(...await b.js(`__mid(__btn('Dosya', 'File'))`)); await b.sleep(500)
      const share = await b.js(`(() => { const r = __item('Paylaş', 'Share').getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom] })()`)
      await b.move((share[0] + share[2]) / 2, (share[1] + share[3]) / 2); await b.sleep(300)
      await still(b, name('share'), [share[0] - 8, 0, 400, 375]); b.close()
      // One view, before and after "Splice the pair".
      b = await session({ w: 864, h: 640, lang, theme, project: `__fixtures.swerveRobot('${lang}')`, view: [37, 0.5, 29, 21.5] })
      const at = await b.js(`(() => { const w = __project().wires.find(w => w.from[0] === 'fl_cc' && w.from[1] === 'can_h_2'); const path = document.querySelector('.vue-flow__edge[data-id="' + w.id + '"] path'); const m = path.getScreenCTM(); for (let f = 0; f < 1; f += 0.002) { const q = path.getPointAtLength(path.getTotalLength() * f).matrixTransform(m); if (q.x > 480 && q.x < 500 && q.y > 60) return [q.x, q.y] } })()`)
      const crop = [at[0] - 180, at[1] - 100, 420, 400]
      await b.click(...at, 'right'); await b.sleep(600)
      await b.move(...await b.js(`__mid(__item('Çifte ek', 'Splice the pair'))`)); await b.sleep(300)
      await still(b, name('menu'), crop)
      await b.js(`__item('Çifte ek', 'Splice the pair').click()`); await b.sleep(1200)
      await b.deselect(); await b.move(600, 600); await b.sleep(500)
      await still(b, name('splice'), crop); b.close()
      // One swerve module selected, with the inspector's align and distribute buttons.
      b = await session({ w: 480, h: 540, lang, theme, project: `__fixtures.swerveRobot('${lang}')`, view: [-2, 5, 38, 42.75] })
      for (const id of ['fl_drive', 'fl_steer', 'fl_cc']) {
        const at = await b.js(`__mid(document.querySelector('.vue-flow__node[data-id="${id}"]'))`)
        for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1, modifiers: 8 })
        await b.sleep(200)
      }
      await b.move(PALETTE + 780, HEADER + 520); await b.sleep(600)
      await still(b, name('multi'), [PALETTE, HEADER, 800, 540]); b.close()
      b = await session({ w: 624, h: 456, lang, theme, project: `__fixtures.subsystemRobot('${lang}')`, plain: true, view: [74, -0.5, 62, 45.3] })
      await still(b, name('zones'), [PALETTE, HEADER, 624, 456]); b.close()
      b = await session({ w: 624, h: 456, lang, theme, project: `__fixtures.swerveRobot('${lang}')`, view: [-3, -3.5, 139, 101.6], plain: true })
      await still(b, name('swerve'), [PALETTE, HEADER, 624, 456]); b.close()
    }
  },
  // The control and power half of the swerve example. Prints where each rule's flag points, in % of the picture.
  async rules() {
    for (const [theme, mode] of THEMES) {
      const b = await session({ w: 880, h: 660, theme, project: `({ ...__fixtures.swerveRobot('en'), zones: [] })`, view: [27, 42, 74, 55.5], plain: true })
      const c = [PALETTE, HEADER, 880, 660]
      await still(b, `rules-${mode}`, c)
      if (mode === 'dark') {
        const spots = { R601: ['bat', 'pos'], R609: ['brk', 'aux'], R615: ['rio', 'pos'], R621: ['vrm', 'pos'], R624: ['pdh', 'main_neg'], R703: ['radio', 'rio'], R709: ['rsl', 'lb'], R617: ['radio', 'pos'] }
        for (const [rule, [n, p]] of Object.entries(spots)) {
          const [x, y] = await b.js(`__pin('${n}', '${p}')`)
          console.log(rule, ((x - c[0]) / c[2] * 100).toFixed(1), ((y - c[1]) / c[3] * 100).toFixed(1))
        }
      }
      b.close()
    }
  },
  // The Systemcore example, cropped to the controller and what hangs on it.
  async systemcore() {
    for (const [theme, mode] of THEMES) {
      const b = await session({ w: 704, h: 440, theme, project: `__fixtures.systemcoreRobot('en')`, view: [-2, 3.5, 51, 31.9], plain: true })
      await still(b, `systemcore-${mode}`, [PALETTE, HEADER, 704, 440]); b.close()
    }
  },
  // Small copies of the part pictures: the originals are up to 1 MB each.
  async parts() {
    const { catalog } = await import('../../shared/catalog')
    for (const d of Object.values(catalog)) if (d.image) await $`magick ${`${import.meta.dir}/../../public${d.image}`} -resize 112x112 -quality 82 ${`${OUT}/parts/${d.id}.webp`}`
  },
  // The share image named in the page's Open Graph tags.
  async og() {
    const b = await session({ w: 1200, h: 630, project: `__fixtures.kitbotRobot('en')`, view: [-6, -4, 110, 57.7] })
    await b.shot(`${TMP}/og.png`, { clip: [PALETTE, HEADER, 1200, 630] })
    await $`magick ${TMP}/og.png -resize 1200x -quality 84 ${OUT}/og.jpg`; b.close()
  },
}

for (const name of only.length ? only : Object.keys(jobs)) {
  if (!jobs[name]) throw new Error(`Unknown job "${name}". Jobs: ${Object.keys(jobs).join(', ')}`)
  console.log(name)
  await jobs[name]()
}
