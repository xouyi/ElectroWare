import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  modules: ['@xouyi/elfui/nuxt'],
  compatibilityDate: '2025-07-15',
  ssr: false,
  devtools: { enabled: true },

  app: {
    head: {
      // Fits titleTemplate before the page's useHead runs (only page: the circuit editor).
      title: 'Devre Tasarımı',
      titleTemplate: '%s — Novatron Sim',
      htmlAttrs: { lang: 'tr' },
      meta: [
        { name: 'theme-color', content: '#050505' },
        { name: 'color-scheme', content: 'dark' },
      ],
    },
  },

  css: ['~/assets/css/main.css'],

  elfui: { theme: 'nova' },

  vite: { plugins: [tailwindcss()] },

  typescript: {
    strict: true,
    // bun:test types are not a dependency; tests are type-stripped and run by `bun test`.
    tsConfig: { exclude: ['../shared/**/*.test.ts'] },
  },
})
