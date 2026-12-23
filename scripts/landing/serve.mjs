// Serves the generated site on a local port: `bun scripts/landing/serve.mjs`.
import { resolve, sep } from 'node:path'

const root = resolve(process.env.ROOT ?? `${import.meta.dir}/../../.output/public`)
Bun.serve({
  port: Number(process.env.PORT ?? 3499),
  hostname: '127.0.0.1',
  async fetch(req) {
    const path = resolve(`${root}${decodeURIComponent(new URL(req.url).pathname)}`)
    if (path !== root && !path.startsWith(root + sep)) return new Response('Not found', { status: 404 })
    for (const f of [path, `${path}/index.html`]) if (await Bun.file(f).exists()) return new Response(Bun.file(f))
    return new Response('Not found', { status: 404 })
  },
})
