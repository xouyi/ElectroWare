// Drives a headless Chromium over the DevTools protocol with a throwaway profile. No dependency: Bun has WebSocket.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const cached = async () => (await Array.fromAsync(new Bun.Glob('chromium_headless_shell-*/*/chrome-headless-shell').scan({ cwd: `${process.env.HOME}/.cache/ms-playwright`, absolute: true })))[0]
const BIN = process.env.CHROME ?? await cached()
if (!BIN) throw new Error('No headless Chromium: set CHROME to a Chrome or Chromium binary.')
export const BASE = process.env.BASE ?? 'http://localhost:3417'

/** Opens `path` in a fresh profile with the given interface language and theme already chosen. */
export async function open({ w = 1440, h = 900, dpr = 1, lang = 'tr', theme = 'nova', mobile = false, path = '/sim', reducedMotion = false } = {}) {
  const dir = mkdtempSync(`${tmpdir()}/electroware-capture-`)
  const proc = spawn(BIN, ['--remote-debugging-port=0', `--user-data-dir=${dir}`, '--hide-scrollbars', '--no-first-run', 'about:blank'])
  const port = await new Promise(res => proc.stderr.on('data', (d) => { const m = String(d).match(/ws:\/\/127\.0\.0\.1:(\d+)/); if (m) res(m[1]) }))
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => { ws.onopen = r })
  let id = 0
  const wait = new Map()
  /** Exceptions, console errors and warnings since the page opened. */
  const logs = []
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id) { wait.get(m.id)(m); wait.delete(m.id) }
    else if (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))) logs.push(JSON.stringify(m.params).slice(0, 300))
  }
  const send = (method, params = {}) => new Promise((res, rej) => {
    wait.set(++id, m => (m.error ? rej(new Error(`${method} ${m.error.message}`)) : res(m.result)))
    ws.send(JSON.stringify({ id, method, params }))
  })
  const sleep = ms => new Promise(r => setTimeout(r, ms))
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, replMode: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile })
  const goto = async (url, ms = 3500) => { await send('Page.navigate', { url: url.startsWith('http') ? url : BASE + url }); await sleep(ms) }
  const shot = async (file, { clip, full } = {}) => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full, ...(clip ? { clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3], scale: 1 } } : {}) })
    await Bun.write(file, Buffer.from(r.data, 'base64'))
  }
  const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...o })
  const move = (x, y, o) => mouse('mouseMoved', x, y, o)
  const down = (x, y, button = 'left') => mouse('mousePressed', x, y, { button, clickCount: 1 })
  const up = (x, y, button = 'left') => mouse('mouseReleased', x, y, { button, clickCount: 1 })
  const click = async (x, y, button = 'left') => { await move(x, y); await down(x, y, button); await up(x, y, button); await sleep(350) }
  await send('Runtime.enable')
  await send('Page.enable')
  if (reducedMotion) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await size(w, h)
  // The dev server loads more modules than the browser keeps timing entries for by default.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'performance.setResourceTimingBufferSize(5000)' })
  await goto('/favicon.ico', 500)
  await js(`localStorage.setItem('electroware:settings', '{"unit":"metric","lang":"${lang}"}'); localStorage.setItem('elfui-theme', '${theme}')`)
  logs.length = 0
  await goto(path)
  const close = () => { proc.kill(); setTimeout(() => rmSync(dir, { recursive: true, force: true }), 300) }
  return { js, goto, shot, size, move, down, up, click, sleep, send, logs, close }
}
