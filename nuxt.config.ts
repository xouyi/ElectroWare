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
      // The light theme was elfwood before ElfUI 1.x (seaelf now): carry a stored choice over before the theme loads.
      script: [{ innerHTML: "try{localStorage.getItem('elfui-theme')==='elfwood'&&localStorage.setItem('elfui-theme','seaelf')}catch(e){}" }],
      meta: [
      ],
    },
  },

  css: ['~/assets/css/main.css'],

  elfui: { theme: 'nova', themes: ['nova', 'seaelf'], persist: 'localStorage', locale: 'tr' },

  vite: { plugins: [tailwindcss()] },

  typescript: {
    strict: true,
    // bun:test types are not a dependency; tests are type-stripped and run by `bun test`.
    tsConfig: { exclude: ['../shared/**/*.test.ts'] },
  },
})
