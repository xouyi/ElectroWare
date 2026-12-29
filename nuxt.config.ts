import tailwindcss from '@tailwindcss/vite'

// Where the site is published: absolute URLs for link previews and search engines.
const SITE = 'https://electroware.xouyi.dev'
const TITLE = 'ElectroWare: FRC robot wiring simulator'
const DESCRIPTION = 'Free browser-based FRC robot wiring simulator: place real parts, wire them, check the 2026 electrical rules and follow a step-by-step build guide. No account.'

export default defineNuxtConfig({
  modules: ['@xouyi/elfui/nuxt'],
  compatibilityDate: '2025-07-15',
  ssr: false,
  devtools: { enabled: true },

  app: {
    head: {
      // What crawlers that run no script see for every route; the pages set their own title and language at runtime.
      title: 'FRC robot wiring simulator',
      titleTemplate: '%s — ElectroWare',
      htmlAttrs: { lang: 'tr' },
      // The light theme was elfwood, then seaelf (bloomelf now): carry a stored choice over before the theme loads.
      script: [{ type: 'application/ld+json', innerHTML: JSON.stringify({
        '@context': 'https://schema.org', '@type': 'WebApplication', name: 'ElectroWare', url: `${SITE}/`, description: DESCRIPTION,
        applicationCategory: 'EducationalApplication', operatingSystem: 'Any', inLanguage: ['en', 'tr'], isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, author: { '@type': 'Person', name: 'xouyi' }, image: `${SITE}/landing/og.jpg`,
      }) }, { innerHTML: "try{/^(elfwood|seaelf)$/.test(localStorage.getItem('elfui-theme'))&&localStorage.setItem('elfui-theme','bloomelf')}catch(e){}" }],
      meta: [
        { name: 'description', content: DESCRIPTION },
        { name: 'keywords', content: 'FRC, FIRST Robotics Competition, robot wiring, electrical simulator, wiring diagram, roboRIO, Systemcore, REV PDH, Talon FX, Kraken, SPARK MAX, CAN bus, FRC elektrik, robot kablolama' },
        { name: 'author', content: 'xouyi' },
        // Before the app runs; app.vue then follows the active theme.
        { name: 'theme-color', content: '#0A0A0A' },
        { name: 'robots', content: 'index, follow, max-image-preview:large' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'ElectroWare' },
        { property: 'og:title', content: TITLE },
        { property: 'og:description', content: DESCRIPTION },
        { property: 'og:url', content: `${SITE}/` },
        { property: 'og:image', content: `${SITE}/landing/og.jpg` },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: 'An FRC robot wiring diagram in ElectroWare: battery, main breaker, PDH, roboRIO and motor controllers.' },
        { property: 'og:locale', content: 'en_US' },
        { property: 'og:locale:alternate', content: 'tr_TR' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: TITLE },
        { name: 'twitter:description', content: DESCRIPTION },
        { name: 'twitter:image', content: `${SITE}/landing/og.jpg` },
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },

  css: ['~/assets/css/main.css'],

  elfui: { theme: 'nova', themes: ['nova', 'bloomelf'], persist: 'localStorage', locale: 'tr' },

  // Nuxt's own check for a newer build; the service worker (modules/offline) does that, and works without a connection.
  experimental: { appManifest: false },

  vite: { plugins: [tailwindcss()] },

  typescript: {
    strict: true,
    // bun:test types are not a dependency; tests are type-stripped and run by `bun test`.
    tsConfig: { exclude: ['../shared/**/*.test.ts'] },
  },
})
