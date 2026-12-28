import { expect, test } from 'bun:test'
import { offlineFiles } from './offline'
import { catalog } from './catalog'

test('keeps the app, the part pictures and the icons', () => {
  const files = ['site.webmanifest', 'icon-192.png', '_nuxt/Cre4opxs.js', '_nuxt/_id_.abc.css', 'devices/pdh.webp', 'brand/electroware-icon.svg']
  expect(offlineFiles(files).sort()).toEqual(files.map(f => `/${f}`).sort())
})

test('leaves out the landing media, pages, crawler files and host settings', () => {
  expect(offlineFiles(['landing/hero-dark.mp4', 'index.html', 'sim/index.html', '200.html', 'robots.txt', 'sitemap.xml', 'sw.js', '_nuxt/builds/latest.json', '_headers', '_redirects', '.nojekyll'])).toEqual([])
})

test('every part picture of the catalog is kept', () => {
  const images = Object.values(catalog).map(d => d.image)
  expect(images.every(i => offlineFiles([i.slice(1)])[0] === i)).toBe(true)
})
