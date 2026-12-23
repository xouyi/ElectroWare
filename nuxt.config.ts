import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  modules: ['@xouyi/elfui/nuxt'],
  compatibilityDate: '2025-07-15',
  ssr: false,
  devtools: { enabled: true },

  app: {
    head: {
      // Fits titleTemplate before the page's useHead runs (the circuit editor; the landing page sets its own).
      title: 'Circuit design',
      titleTemplate: '%s — ElectroWare',
      htmlAttrs: { lang: 'tr' },
      // The light theme was elfwood before ElfUI 1.x (seaelf now): carry a stored choice over before the theme loads.
      script: [{ innerHTML: "try{localStorage.getItem('elfui-theme')==='elfwood'&&localStorage.setItem('elfui-theme','seaelf')}catch(e){}" }],
      meta: [
        { name: 'description', content: 'Free browser-based FRC robot wiring simulator: place parts, wire them, check the electrical rules, follow a build guide.' },
        { property: 'og:title', content: 'ElectroWare' },
        { property: 'og:description', content: 'Free browser-based FRC robot wiring simulator: place parts, wire them, check the electrical rules, follow a build guide.' },
        { property: 'og:type', content: 'website' },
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
