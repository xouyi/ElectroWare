<script setup lang="ts">
// The public landing page. Every picture and clip under public/landing is a capture of the running app.
import { content } from '../components/landing/content'
import { PALETTE_GROUPS, catalog, paletteGroup } from '../../shared/catalog'
import { REPO_URL, SIM_PATH, exampleHash } from '../utils/landingLinks'
import { SHARE_PARAM } from '../../shared/share'

const t = computed(() => content[uiLang.value])
const lang = uiLang

const base = useRuntimeConfig().app.baseURL
const media = (name: string) => `${base}landing/${name}`
const simHref = useRouter().resolve(SIM_PATH).href
// Links shared before the simulator moved to its own route carry the project in the hash of the root URL.
if (location.hash.startsWith(SHARE_PARAM)) location.replace(simHref + location.hash)
// A full page load (plain <a>): the simulator reads the project from the hash when it mounts.
const exampleHref = ref(simHref)
watch(uiLang, async (l) => { exampleHref.value = simHref + await exampleHash(l) }, { immediate: true })

const groups = PALETTE_GROUPS.map(id => ({ id, names: Object.values(catalog).filter(d => paletteGroup(d) === id).map(d => d.name) }))

// The four step clips; place is language neutral, the others show interface text.
const steps = computed(() => [
  { src: 'place', w: 960, h: 720 },
  { src: `wire${uiLang.value}`, w: 960, h: 720 },
  { src: `check${uiLang.value}`, w: 844, h: 652 },
  { src: `guide${uiLang.value}`, w: 844, h: 652 },
])

const shots = computed(() => {
  const l = uiLang.value, c = t.value
  return [
    { ...c.zones, src: `zones-${l}`, w: 960, h: 701, span: '' },
    { ...c.theme, src: `light-${l}`, w: 960, h: 701, span: '' },
    { ...c.multi, src: `multi-${l}`, w: 1280, h: 692, span: 'md:col-span-2' },
    { ...c.menu, src: `menu-${l}`, w: 960, h: 780, span: '' },
    { ...c.splice, src: 'splice', w: 840, h: 630, span: '' },
  ]
})

const sections = computed(() => [
  ['how', t.value.nav.how], ['features', t.value.nav.features], ['parts', t.value.nav.parts],
  ['rules', t.value.nav.rules], ['limits', t.value.nav.limits],
])

const image = `${location.origin}${media('og.jpg')}`
useHead({ title: () => t.value.title, titleTemplate: '%s' })
useSeoMeta({
  description: () => t.value.description,
  ogType: 'website',
  ogTitle: () => t.value.title,
  ogDescription: () => t.value.description,
  ogImage: image,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  twitterCard: 'summary_large_image',
})
</script>

<template>
  <div class="overflow-x-clip">
    <header class="border-b border-border">
      <div class="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 sm:px-6">
        <p class="mr-auto flex flex-col leading-tight">
          <span class="font-semibold text-primary">ElectroWare</span>
          <span class="text-[11px] text-muted-foreground">{{ t.credit }}</span>
        </p>
        <nav :aria-label="t.nav.label" class="mr-2 hidden gap-4 text-sm lg:flex">
          <a v-for="[id, name] in sections" :key="id" :href="`#${id}`" class="text-muted-foreground hover:text-foreground">{{ name }}</a>
        </nav>
        <div class="flex" role="group" :aria-label="t.language">
          <ElfButton v-for="l in (['tr', 'en'] as const)" :key="l" :variant="lang === l ? 'default' : 'outline'" size="sm" class="min-w-9" :aria-pressed="lang === l" :lang="l" @click="lang = l">{{ l.toUpperCase() }}</ElfButton>
        </div>
        <ThemeToggle />
        <a :href="REPO_URL" class="px-1 text-sm underline-offset-4 hover:underline">{{ t.github }}</a>
      </div>
    </header>

    <main>
      <section class="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16" aria-labelledby="hero-title">
        <div class="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-end lg:gap-12">
          <div>
            <h1 id="hero-title" class="text-5xl font-bold tracking-tight text-primary sm:text-7xl">ElectroWare</h1>
            <p class="mt-4 max-w-[22ch] text-balance text-2xl font-semibold leading-tight sm:text-4xl">{{ t.statement }}</p>
          </div>
          <div>
            <p class="max-w-prose text-muted-foreground">{{ t.lead }}</p>
            <div class="mt-5 hidden flex-wrap gap-3 lg:flex">
              <ElfButton as-child size="lg"><NuxtLink :to="SIM_PATH">{{ t.open }}</NuxtLink></ElfButton>
              <ElfButton as-child size="lg" variant="outline"><a :href="exampleHref">{{ t.example }}</a></ElfButton>
            </div>
            <div class="mt-5 lg:hidden">
              <ElfButton as-child size="lg" class="h-auto min-h-11 whitespace-normal py-2"><a :href="exampleHref">{{ t.phoneOpen }}</a></ElfButton>
              <p class="mt-3 max-w-prose border-l-2 border-primary pl-3 text-sm">{{ t.phoneNote }}</p>
            </div>
          </div>
        </div>
        <LandingVideo class="mt-10" :src="media('hero')" :width="1280" :height="720" :alt="t.heroAlt" :pause-label="t.pause" :play-label="t.play" eager />
      </section>

      <section id="how" class="border-t border-border" aria-labelledby="how-title">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 id="how-title" class="text-3xl font-bold tracking-tight">{{ t.howTitle }}</h2>
          <ol class="mt-10">
            <li v-for="(step, i) in t.steps" :key="i" class="relative grid gap-5 pb-14 pl-12 last:pb-0 lg:grid-cols-[2fr_3fr] lg:gap-10 lg:pl-16">
              <!-- One red and black pair runs from terminal to terminal, like the wires on the canvas. -->
              <span v-if="i < t.steps.length - 1" class="absolute bottom-0 left-2.5 top-8 flex gap-1.5" aria-hidden="true">
                <span class="w-0.5 bg-wire-red" /><span class="w-0.5 bg-wire-casing" />
              </span>
              <span class="absolute left-0 top-0 grid size-8 place-items-center bg-primary font-mono font-bold text-primary-foreground" aria-hidden="true">{{ i + 1 }}</span>
              <div>
                <h3 class="text-xl font-semibold leading-8">{{ step.title }}</h3>
                <p class="mt-2 max-w-prose text-muted-foreground">{{ step.text }}</p>
              </div>
              <LandingVideo :key="steps[i]!.src" :src="media(steps[i]!.src)" :width="steps[i]!.w" :height="steps[i]!.h" :alt="step.alt" :pause-label="t.pause" :play-label="t.play" />
            </li>
          </ol>
        </div>
      </section>

      <section id="features" class="border-t border-border" aria-labelledby="features-title">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 id="features-title" class="text-3xl font-bold tracking-tight">{{ t.featuresTitle }}</h2>

          <div class="mt-10 grid items-center gap-8 md:grid-cols-[1fr_auto] md:gap-16">
            <div>
              <h3 class="text-2xl font-semibold">{{ t.guide.title }}</h3>
              <p class="mt-3 max-w-prose text-muted-foreground">{{ t.guide.text }}</p>
            </div>
            <img :src="media(`phone-${lang}.webp`)" :alt="t.guide.alt" width="585" height="1170" loading="lazy" class="mx-auto h-auto w-full max-w-72 border border-border">
          </div>

          <div class="mt-14 grid gap-x-8 gap-y-12 md:grid-cols-2">
            <figure v-for="s in shots" :key="s.src" :class="s.span">
              <img :src="media(`${s.src}.webp`)" :alt="s.alt" :width="s.w" :height="s.h" loading="lazy" class="h-auto w-full border border-border">
              <figcaption class="mt-3">
                <h3 class="text-lg font-semibold">{{ s.title }}</h3>
                <p class="mt-1 max-w-prose text-muted-foreground">{{ s.text }}</p>
              </figcaption>
            </figure>
          </div>

          <div class="mt-14 grid items-start gap-8 border-t border-border pt-12 md:grid-cols-[1fr_auto] md:gap-16">
            <div class="grid gap-8">
              <div v-for="f in [t.export, t.share]" :key="f.title">
                <h3 class="text-2xl font-semibold">{{ f.title }}</h3>
                <p class="mt-3 max-w-prose text-muted-foreground">{{ f.text }}</p>
              </div>
            </div>
            <img :src="media(`export-${lang}.webp`)" :alt="`${t.export.alt} ${t.share.alt}`" width="630" height="743" loading="lazy" class="mx-auto h-auto w-full max-w-72 border border-border">
          </div>
        </div>
      </section>

      <section id="parts" class="border-t border-border bg-card" aria-labelledby="parts-title">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 id="parts-title" class="text-3xl font-bold tracking-tight">{{ t.partsTitle }}</h2>
          <p class="mt-3 max-w-prose text-muted-foreground">{{ t.partsText }}</p>
          <div class="mt-8 gap-8 sm:columns-2 lg:columns-3">
            <div v-for="g in groups" :key="g.id" class="mb-8 break-inside-avoid">
              <h3 class="border-b-2 border-primary pb-1 font-semibold">{{ t.categories[g.id] }}</h3>
              <ul class="font-mono text-sm">
                <li v-for="name in g.names" :key="name" class="border-b border-border py-1.5">{{ name }}</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="rules" class="border-t border-border" aria-labelledby="rules-title">
        <div class="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[2fr_3fr] lg:gap-12">
          <div>
            <h2 id="rules-title" class="text-3xl font-bold tracking-tight">{{ t.rulesTitle }}</h2>
            <p class="mt-3 max-w-prose text-muted-foreground">{{ t.rulesText }}</p>
          </div>
          <table class="w-full border-collapse text-left">
            <thead>
              <tr class="border-b-2 border-primary">
                <th scope="col" class="w-20 py-2 font-semibold">{{ t.ruleHead.number }}</th>
                <th scope="col" class="py-2 font-semibold">{{ t.ruleHead.check }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="[rule, text] in t.rules" :key="rule" class="border-b border-border align-top">
                <th scope="row" class="py-2.5 font-mono font-normal text-primary">{{ rule }}</th>
                <td class="py-2.5">{{ text }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="limits" class="border-t border-border" aria-labelledby="limits-title">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div class="border-l-4 border-primary pl-5">
            <h2 id="limits-title" class="text-2xl font-bold">{{ t.limitsTitle }}</h2>
            <ul class="mt-4 grid max-w-prose gap-3 text-muted-foreground">
              <li v-for="line in t.limits" :key="line">{{ line }}</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="border-t border-border bg-card" aria-labelledby="cta-title">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 id="cta-title" class="text-3xl font-bold tracking-tight sm:text-4xl">{{ t.ctaTitle }}</h2>
          <p class="mt-3 max-w-prose text-muted-foreground">{{ t.ctaText }}</p>
          <div class="mt-6 hidden flex-wrap gap-3 lg:flex">
            <ElfButton as-child size="lg"><NuxtLink :to="SIM_PATH">{{ t.open }}</NuxtLink></ElfButton>
            <ElfButton as-child size="lg" variant="outline"><a :href="exampleHref">{{ t.example }}</a></ElfButton>
          </div>
          <div class="mt-6 lg:hidden">
            <ElfButton as-child size="lg" class="h-auto min-h-11 whitespace-normal py-2"><a :href="exampleHref">{{ t.phoneOpen }}</a></ElfButton>
            <p class="mt-3 max-w-prose text-sm text-muted-foreground">{{ t.phoneNote }}</p>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-border">
      <div class="mx-auto flex max-w-7xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted-foreground sm:px-6">
        <span class="font-semibold text-foreground">ElectroWare</span>
        <span>{{ t.credit }}</span>
        <span>{{ t.licence }}</span>
        <a :href="REPO_URL" class="ml-auto text-foreground underline underline-offset-4">{{ t.github }}</a>
      </div>
    </footer>
  </div>
</template>
