import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createResolver, defineNuxtModule } from 'nuxt/kit'
import { offlineFiles } from '../../shared/offline'

/** Writes `/sw.js` into a production build: sw.js of this folder, headed by the list of files it keeps. */
export default defineNuxtModule({
  meta: { name: 'offline' },
  setup(_, nuxt) {
    const source = createResolver(import.meta.url).resolve('./sw.js')
    nuxt.hook('nitro:build:public-assets', (nitro) => {
      const dir = nitro.options.output.publicDir
      const files = offlineFiles(readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(e => e.isFile())
        .map(e => join(e.parentPath, e.name).slice(dir.length).replaceAll('\\', '/').replace(/^\//, '')))
      const worker = readFileSync(source, 'utf8')
      // Changes only when something the app shows does, so a new build of the same app does not announce an update.
      const hash = createHash('sha256').update(worker).update(JSON.stringify(nuxt.options.app.head))
      for (const f of files) hash.update(f).update(readFileSync(join(dir, f)))
      writeFileSync(join(dir, 'sw.js'), `const VERSION = '${hash.digest('hex').slice(0, 16)}'\nconst FILES = ${JSON.stringify(files)}\n${worker}`)
    })
  },
})
