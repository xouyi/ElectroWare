/* global VERSION, FILES */
// The service worker: keeps the simulator on the device so it opens without a connection. The build puts VERSION and
// FILES above this line (see index.ts). One cache per version, filled completely or not at all, so files of two
// versions never mix. Projects are not here: they live in localStorage.
const PREFIX = 'electroware-'
const CACHE = PREFIX + VERSION
const PAGE = '/sim'
const kept = new Set(FILES)

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    // Names under /_nuxt/ carry a content hash; the rest is checked with the server.
    await cache.addAll(FILES.map(f => new Request(f, { cache: f.startsWith('/_nuxt/') ? 'default' : 'no-cache' })))
    const page = await fetch(PAGE, { cache: 'no-cache' })
    if (!page.ok) throw new Error(`${PAGE}: ${page.status}`)
    // A copy: hosts may redirect /sim to /sim/, and browsers refuse a redirected answer to a navigation.
    await cache.put(PAGE, new Response(await page.blob(), { headers: { 'content-type': 'text/html; charset=utf-8' } }))
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
  })())
})

// The page asks for this once the user accepts the update; until then the old version keeps running.
self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting()
})

const stored = async key => (await caches.open(CACHE)).match(key)

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (request.mode === 'navigate') {
    // The simulator opens from the device at once, even on a venue network that is connected but dead. Other pages come
    // from the network, or start the app without one.
    if (/^\/sim\/?$/.test(url.pathname)) event.respondWith(stored(PAGE).then(r => r ?? fetch(request)))
    else event.respondWith(fetch(request).catch(async e => (await stored(PAGE)) ?? Promise.reject(e)))
  }
  else if (kept.has(url.pathname)) event.respondWith(stored(url.pathname).then(r => r ?? fetch(request)))
})
