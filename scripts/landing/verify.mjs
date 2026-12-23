// Checks the built landing page: overflow, headings, clipped text, broken media, contrast, links, focus, console errors.
import { open } from './cdp.mjs'

const failures = []
const expect = (ok, what) => { if (!ok) failures.push(what) }

const PROBE = `await (async () => {
  for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)) }
  await new Promise(r => setTimeout(r, 800))
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data] }
  const lum = c => c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0)
  const behind = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 200) return c } return [255, 255, 255, 255] }
  const shown = e => e.getClientRects().length && !e.closest('.sr-only')
  const texts = [...document.querySelectorAll('h1,h2,h3,p,a,button,td,th,dt,dd,li,span,figcaption')].filter(e => shown(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
  const contrast = texts.map((e) => { const [a, b] = [lum(rgba(getComputedStyle(e).color)), lum(behind(e))].sort((x, y) => y - x); return [(a + .05) / (b + .05), e.textContent.trim().slice(0, 30)] }).filter(x => x[0] < 4.5)
  const clipped = texts.filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 || (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') }).map(e => e.textContent.trim().slice(0, 30))
  // Every picture and clip, with its frame, stays inside the column the header content sits in.
  const col = document.querySelector('header > div'), pad = parseFloat(getComputedStyle(col).paddingRight), box = col.getBoundingClientRect()
  const outside = [...document.querySelectorAll('main img, main video, main video + button')].map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.right > box.right - pad + 0.5 || r.left < box.left + pad - 0.5).map(([e, r]) => (e.currentSrc || e.src || e.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right))
  scrollTo(0, 0)
  return {
    width: document.documentElement.scrollWidth, h1: document.querySelectorAll('h1').length,
    landmarks: ['header', 'main', 'footer', 'nav'].filter(t => !document.querySelector(t)),
    lang: document.documentElement.lang, title: document.title,
    broken: [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.src),
    noAlt: [...document.images].filter(i => !i.hasAttribute('alt') || !i.getAttribute('width')).map(i => i.src),
    videos: [...document.querySelectorAll('video')].filter(v => v.readyState < 2).map(v => v.currentSrc),
    playing: [...document.querySelectorAll('video')].filter((v) => { const r = v.getBoundingClientRect(); return !v.paused && (r.top > innerHeight + 110 || r.bottom < -110) }).length,
    anchors: [...document.querySelectorAll('a[href^="#"]')].filter(a => !document.querySelector(a.getAttribute('href'))).map(a => a.href),
    contrast, clipped, outside } })()`

for (const w of [360, 375, 768, 1024, 1280, 1440, 1600, 1873, 1920, 2560]) for (const theme of ['nova', 'seaelf']) for (const lang of ['tr', 'en']) {
  const at = `${w} ${theme} ${lang}`
  const b = await open({ w, h: w < 768 ? 780 : 900, lang, theme, path: '/', mobile: w < 768 })
  const r = await b.js(PROBE)
  expect(r.width === w, `${at}: page is ${r.width}px wide`)
  expect(r.h1 === 1, `${at}: ${r.h1} h1`)
  expect(r.lang === lang, `${at}: html lang ${r.lang}`)
  for (const k of ['landmarks', 'broken', 'noAlt', 'videos', 'anchors', 'contrast', 'clipped', 'outside']) expect(!r[k].length, `${at}: ${k} ${JSON.stringify(r[k].slice(0, 6))}`)
  expect(!r.playing, `${at}: ${r.playing} clips play off screen`)
  expect(!b.logs.length, `${at}: console ${b.logs[0]}`)
  console.log(at, r.title)
  b.close()
}

// Each link into the simulator opens what it names.
for (const lang of ['tr', 'en']) for (const [w, h] of [[1440, 900], [375, 812]]) {
  const page = await open({ w, h, lang, path: '/', mobile: w < 768 })
  const hrefs = await page.js(`[...new Set([...document.querySelectorAll('a')].filter(a => a.getClientRects().length && a.href.includes('/sim')).map(a => a.href))]`)
  page.close()
  expect(hrefs.length === (w < 768 ? 3 : 4), `${w} ${lang}: ${hrefs.length} simulator links`)
  for (const href of hrefs) {
    const b = await open({ w, h, lang, path: new URL(href).pathname + new URL(href).hash, mobile: w < 768 })
    const s = await b.js(`({ path: location.pathname, name: JSON.parse(localStorage.getItem('electroware:project') ?? '{}').name, dialog: !!document.querySelector('[role=alertdialog]') })`)
    console.log(w, lang, href.length, s.path, s.name)
    expect(s.path.startsWith('/sim') && !s.dialog && (!href.includes('#') || s.name), `${w} ${lang}: link opened ${JSON.stringify(s)}`)
    expect(!b.logs.length, `${w} ${lang}: simulator console ${b.logs[0]}`)
    b.close()
  }
}

// Reduced motion shows stills; the keyboard focus ring is drawn on every stop.
const b = await open({ path: '/', reducedMotion: true })
expect(await b.js(`matchMedia('(prefers-reduced-motion: reduce)').matches && !document.querySelector('video')`), 'reduced motion still has videos')
for (let i = 0; i < 25; i++) {
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  const f = await b.js(`(() => { const e = document.activeElement, s = getComputedStyle(e); return [e.textContent.trim().slice(0, 30) || e.getAttribute('aria-label'), s.outlineStyle !== 'none' || s.boxShadow !== 'none', e.tagName] })()`)
  if (f[2] === 'BODY') { expect(i > 10, `focus is on the page after ${i + 1} tabs`); console.log('tab stops', i); break } // past the last control
  expect(f[1], `no focus ring on "${f[0]}"`)
}
b.close()

console.log(failures.length ? `\n${failures.length} failures\n${failures.join('\n')}` : '\nall checks passed')
process.exit(failures.length ? 1 : 0)
