/**
 * Which files of the built site the service worker keeps on the device: what the simulator needs. The landing page's
 * pictures and videos (most of the site's weight) stay online, and so do pages and files only crawlers read.
 */
export const offlineFiles = (files: string[]): string[] => files
  .filter(f => !/^landing\/|\.html$|^_nuxt\/builds\/|^(robots\.txt|sitemap\.xml|sw\.js)$|^[._](?!nuxt\/)/.test(f))
  .map(f => `/${f}`)
  .sort()
