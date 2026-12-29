<script setup lang="ts">
// The public landing page. Every picture and clip under public/landing is a capture of the running app (scripts/landing).
import { content } from '../components/landing/content'
import { REPO_URL, SIM_PATH, exampleHash } from '../utils/landingLinks'
import { swerveRobot } from '../../shared/engine/fixtures'
import { kitbotRobot } from '../../shared/engine/guideSchematics'
import { systemcoreRobot } from '../../shared/engine/systemcoreFixtures'
import { SHARE_PARAM } from '../../shared/share'

const t = computed(() => content[uiLang.value])
const lang = uiLang
const { theme } = useElfTheme<string>()
const mode = computed(() => (theme.value === 'bloomelf' ? 'light' : 'dark'))

const base = useRuntimeConfig().app.baseURL
const media = (name: string) => `${base}landing/${name}`
/** A capture in the page's language and theme. */
const capture = (name: string) => media(`${name}-${lang.value}-${mode.value}`)
const simHref = useRouter().resolve(SIM_PATH).href
// Links shared before the simulator moved to its own route carry the project in the hash of the root URL.
if (location.hash.startsWith(SHARE_PARAM)) location.replace(simHref + location.hash)
// Full page loads (plain <a>): the simulator reads the project from the hash when it mounts.
const kitbotHref = ref(simHref), swerveHref = ref(simHref), systemcoreHref = ref(simHref)
watch(uiLang, async (l) => {
  kitbotHref.value = simHref + await exampleHash(kitbotRobot(l))
  swerveHref.value = simHref + await exampleHash(swerveRobot(l))
  systemcoreHref.value = simHref + await exampleHash(systemcoreRobot(l))
}, { immediate: true })

// On a narrow screen each clip is cropped to the side where its action happens, so the text in it stays readable.
const CROP = 'max-sm:aspect-square max-sm:object-cover'
const steps = [
  { src: 'place', fit: `${CROP} max-sm:object-left` },
  { src: 'wire', fit: `${CROP} max-sm:object-center` },
  { src: 'check', fit: `${CROP} max-sm:object-right` },
  { src: 'guide', fit: `${CROP} max-sm:object-right` },
]
// Where each hero label sits, in % of the picture.
const HERO_TAGS = { rio: 'left-[14%] top-[33.5%]', pdh: 'left-[50%] top-[12.5%]', motors: 'left-[81%] top-[66%]', battery: 'left-[13.5%] top-[94%]', breaker: 'left-[35%] top-[94%]' } as const

const sections = computed(() => [
  ['how', t.value.nav.how], ['phone', t.value.nav.phone], ['tools', t.value.nav.tools],
  ['rules', t.value.nav.rules], ['systemcore', t.value.nav.systemcore], ['parts', t.value.nav.parts],
])

const image = `${location.origin}${media('og.jpg')}`
useHead({ title: () => t.value.title, titleTemplate: '%s', link: [{ rel: 'canonical', href: `${location.origin}${base}` }] })
useSeoMeta({
  description: () => t.value.description,
  ogType: 'website',
  ogSiteName: 'ElectroWare',
  ogLocale: () => (lang.value === 'tr' ? 'tr_TR' : 'en_US'),
  ogTitle: () => t.value.title,
  ogDescription: () => t.value.description,
  ogImage: image,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: () => t.value.heroAlt,
  twitterCard: 'summary_large_image',
})
</script>

<template>
  <div class="overflow-x-clip">
    <header class="border-b border-border">
      <div class="wrap flex items-center py-2 sm:gap-2">
        <div class="mr-auto flex items-center gap-2.5">
          <BrandMark large />
          <p class="flex flex-col leading-tight">
            <span class="text-lg font-semibold text-primary">ElectroWare</span>
            <span class="text-[11px] text-muted-foreground">{{ t.credit }}</span>
          </p>
        </div>
        <nav :aria-label="t.nav.label" class="mr-4 hidden gap-5 text-sm lg:flex">
          <a v-for="[id, name] in sections" :key="id" :href="`#${id}`" class="text-muted-foreground hover:text-foreground">{{ name }}</a>
        </nav>
        <div class="flex" role="group" :aria-label="t.language">
          <ElfButton v-for="l in (['tr', 'en'] as const)" :key="l" :variant="lang === l ? 'secondary' : 'ghost'" size="sm" class="min-w-9 pointer-coarse:h-11" :aria-pressed="lang === l" :lang="l" @click="lang = l">{{ l.toUpperCase() }}</ElfButton>
        </div>
        <ThemeToggle class="pointer-coarse:size-11" />
        <a :href="REPO_URL" class="hidden px-1 sm:inline text-sm underline-offset-4 hover:underline">{{ t.github }}</a>
        <ElfButton as-child size="sm" class="max-sm:px-2 sm:ml-1 pointer-coarse:h-11"><NuxtLink :to="SIM_PATH">{{ t.simulator }}</NuxtLink></ElfButton>
      </div>
    </header>

    <main>
      <section class="wrap grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-12 lg:gap-8 lg:py-20" aria-labelledby="hero-title">
        <div class="lg:col-span-5">
          <h1 id="hero-title" class="max-w-[11ch] text-balance text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl xl:text-7xl">{{ t.statement }}</h1>
          <p class="mt-6 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">{{ t.lead }}</p>
          <div class="mt-8 hidden flex-wrap gap-3 lg:flex">
            <ElfButton as-child size="lg"><NuxtLink :to="SIM_PATH">{{ t.open }}</NuxtLink></ElfButton>
            <ElfButton as-child size="lg" variant="outline"><a :href="kitbotHref">{{ t.example }}</a></ElfButton>
          </div>
          <div class="mt-8 lg:hidden">
            <ElfButton as-child size="lg" class="h-auto min-h-12 whitespace-normal py-2"><a :href="kitbotHref">{{ t.phoneOpen }}</a></ElfButton>
            <p class="mt-3 max-w-[52ch] text-sm text-muted-foreground">{{ t.phoneNote }}</p>
          </div>
        </div>
        <div class="relative lg:col-span-7">
          <LandingVideo :key="mode" :src="media(`hero-${mode}`)" :width="1600" :height="1066" :alt="t.heroAlt" :pause-label="t.pause" :play-label="t.play" eager />
          <span v-for="(place, id) in HERO_TAGS" :key="id" aria-hidden="true" class="absolute hidden -translate-x-1/2 -translate-y-1/2 whitespace-nowrap border border-border bg-background px-1.5 text-xs leading-5 sm:block" :class="place">{{ t.heroTags[id] }}</span>
        </div>
      </section>

      <section id="how" class="border-t border-border" aria-labelledby="how-title">
        <div class="wrap band">
          <h2 id="how-title" class="h2">{{ t.howTitle }}</h2>
          <!-- One red and black pair runs from terminal to terminal in reading order, like the wires on the canvas. -->
          <ol class="mt-12 grid gap-y-16 lg:grid-cols-2 lg:gap-x-10 lg:gap-y-24">
            <li v-for="(step, i) in t.steps" :key="i" class="step relative grid gap-5 lg:row-span-3 lg:grid-rows-subgrid">
              <div class="rail relative" aria-hidden="true">
                <span class="relative z-10 grid size-9 place-items-center border-2 border-foreground bg-background font-mono font-bold">{{ i + 1 }}</span>
              </div>
              <div>
                <h3 class="h3">{{ step.title }}</h3>
                <p class="mt-2 max-w-[56ch] text-muted-foreground">{{ step.text }}</p>
              </div>
              <LandingVideo :key="capture(steps[i]!.src)" :src="capture(steps[i]!.src)" :width="1120" :height="764" :alt="step.alt" :pause-label="t.pause" :play-label="t.play" :fit="steps[i]!.fit" />
            </li>
          </ol>
        </div>
      </section>

      <section id="phone" class="border-t border-border bg-card" aria-labelledby="phone-title">
        <div class="wrap band grid gap-x-8 gap-y-12 lg:grid-cols-12">
          <div class="flex flex-col lg:col-span-7">
            <h2 id="phone-title" class="h2">{{ t.phone.title }}</h2>
            <p class="lead">{{ t.phone.text }}</p>
            <!-- The CAN pair carries the project from the computer to the phone. -->
            <ol class="mt-12 flex grow flex-col">
              <li v-for="(s, i) in t.phone.steps" :key="i" class="signal relative pb-10 pl-14 last:grow lg:last:pb-20">
                <span class="absolute left-0 top-0 z-10 grid size-9 place-items-center border-2 border-foreground bg-card font-mono font-bold" aria-hidden="true">{{ i + 1 }}</span>
                <div class="grid gap-5" :class="i === 1 && 'sm:grid-cols-[1fr_20rem] sm:gap-8 lg:grid-cols-[1fr_15rem] xl:grid-cols-[1fr_20rem]'">
                  <div>
                    <h3 class="h3 pt-1">{{ s.title }}</h3>
                    <p class="mt-2 max-w-[52ch] text-muted-foreground">{{ s.text }}</p>
                  </div>
                  <div v-if="i === 0" class="border border-outline bg-secondary p-2.5">
                    <img :src="`${capture('phone-wide')}.webp`" :alt="t.phone.wideAlt" width="1704" height="786" loading="lazy" class="block h-auto w-full border border-border">
                  </div>
                  <img v-if="i === 1" :src="`${capture('share')}.webp`" :alt="t.phone.shareAlt" width="640" height="600" loading="lazy" class="h-auto w-full max-w-80 self-start border border-border">
                </div>
              </li>
            </ol>
          </div>
          <div class="lg:col-span-5 lg:self-end lg:justify-self-end">
            <div class="relative z-10 mx-auto w-full max-w-94 border border-outline bg-secondary p-2.5">
              <img :src="`${capture('phone')}.webp`" :alt="t.phone.alt" width="780" height="1688" loading="lazy" class="block h-auto w-full border border-border">
            </div>
          </div>
        </div>
      </section>

      <section id="tools" class="border-t border-border" aria-labelledby="tools-title">
        <div class="wrap band">
          <h2 id="tools-title" class="h2">{{ t.toolsTitle }}</h2>

          <div class="mt-12 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            <div class="sm:col-span-2 lg:col-span-1">
              <h3 class="h3">{{ t.splice.title }}</h3>
              <p class="mt-2 max-w-[56ch] text-muted-foreground">{{ t.splice.text }}</p>
            </div>
            <figure v-for="f in ([['menu', t.splice.before, t.splice.beforeAlt], ['splice', t.splice.after, t.splice.afterAlt]] as const)" :key="f[0]">
              <img :src="`${capture(f[0])}.webp`" :alt="f[2]" width="840" height="800" loading="lazy" class="h-auto w-full border border-border">
              <figcaption class="mt-2 text-sm text-muted-foreground">{{ f[1] }}</figcaption>
            </figure>
          </div>

          <div class="mt-16 grid gap-x-8 gap-y-5 lg:mt-24 lg:grid-cols-3">
            <img :src="`${capture('multi')}.webp`" :alt="t.multi.alt" width="1600" height="1080" loading="lazy" class="h-auto w-full border border-border max-sm:aspect-square max-sm:object-cover max-sm:object-left lg:col-span-2">
            <div class="max-lg:order-first">
              <h3 class="h3">{{ t.multi.title }}</h3>
              <p class="mt-2 max-w-[56ch] text-muted-foreground">{{ t.multi.text }}</p>
            </div>
          </div>

          <div class="mt-16 grid gap-x-8 gap-y-14 lg:mt-24 lg:grid-cols-2">
            <div>
              <h3 class="h3">{{ t.zones.title }}</h3>
              <p class="mb-5 mt-2 max-w-[56ch] text-muted-foreground">{{ t.zones.text }}</p>
              <img :src="`${capture('zones')}.webp`" :alt="t.zones.alt" width="1248" height="912" loading="lazy" class="h-auto w-full border border-border">
            </div>
            <div>
              <h3 class="h3">{{ t.theme.title }}</h3>
              <p class="mb-5 mt-2 max-w-[56ch] text-muted-foreground">{{ t.theme.text }}</p>
              <ElfImageCompare :ratio="1248 / 912" :before-label="t.theme.dark" :after-label="t.theme.light" :label="t.theme.compare">
                <template #before><img :src="media(`swerve-${lang}-dark.webp`)" :alt="t.theme.alt" width="1248" height="912" loading="lazy" draggable="false"></template>
                <template #after><img :src="media(`swerve-${lang}-light.webp`)" alt="" width="1248" height="912" loading="lazy" draggable="false"></template>
              </ElfImageCompare>
            </div>
          </div>

          <div class="mt-16 grid gap-x-8 gap-y-6 lg:mt-24 lg:grid-cols-3">
            <div>
              <h3 class="h3">{{ t.export.title }}</h3>
              <p class="mt-2 text-muted-foreground">{{ t.export.text }}</p>
            </div>
            <dl class="border-t-2 border-foreground lg:col-span-2">
              <div v-for="[format, text] in t.export.formats" :key="format" class="grid grid-cols-[6.5rem_1fr] border-b border-border py-3 sm:grid-cols-[9rem_1fr]">
                <dt class="font-mono">{{ format }}</dt>
                <dd class="text-muted-foreground">{{ text }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section id="rules" class="border-t border-border bg-card" aria-labelledby="rules-title">
        <div class="wrap band">
          <h2 id="rules-title" class="h2">{{ t.rulesTitle }}</h2>
          <p class="lead">{{ t.rulesText }}</p>
          <LandingRules class="mt-12" :t="t" :image="media(`rules-${mode}.webp`)" />
        </div>
      </section>

      <section id="systemcore" class="border-t border-border" aria-labelledby="systemcore-title">
        <div class="wrap band">
          <div class="grid items-center gap-x-8 gap-y-10 lg:grid-cols-12">
            <div class="lg:col-span-5">
              <h2 id="systemcore-title" class="h2">{{ t.systemcore.title }}</h2>
              <p class="lead">{{ t.systemcore.text }}</p>
              <div class="mt-6 grid max-w-[62ch] gap-2 border-l-2 border-primary pl-4 text-sm leading-relaxed">
                <p>{{ t.systemcore.legal }}</p>
                <p class="text-muted-foreground">{{ t.systemcore.preview }}</p>
              </div>
              <ElfButton as-child size="lg" variant="outline" class="mt-8 pointer-coarse:h-12"><a :href="systemcoreHref">{{ t.systemcore.open }}</a></ElfButton>
            </div>
            <img :src="media(`systemcore-${mode}.webp`)" :alt="t.systemcore.alt" width="1408" height="880" loading="lazy" class="h-auto w-full border border-border lg:col-span-7">
          </div>
          <!-- One block per connector, side by side like a terminal strip. -->
          <dl class="mt-10 grid border-t-2 border-foreground sm:grid-cols-2 lg:mt-14 lg:grid-cols-4">
            <div v-for="[name, text] in t.systemcore.specs" :key="name" class="border-b border-border py-4 sm:pr-6 lg:border-b-0 lg:border-l lg:pl-4 lg:first:border-l-0 lg:first:pl-0">
              <dt class="font-semibold">{{ name }}</dt>
              <dd class="mt-1 text-muted-foreground">{{ text }}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="parts" class="border-t border-border bg-card" aria-labelledby="parts-title">
        <div class="wrap band">
          <h2 id="parts-title" class="h2">{{ t.partsTitle }}</h2>
          <p class="lead">{{ t.partsText }}</p>
          <LandingParts class="mt-10" :t="t" />
        </div>
      </section>

      <section id="limits" class="border-t border-border" aria-labelledby="limits-title">
        <div class="wrap grid gap-x-8 gap-y-6 py-16 lg:grid-cols-3 lg:py-20">
          <h2 id="limits-title" class="h2">{{ t.limitsTitle }}</h2>
          <ul class="border-t border-border lg:col-span-2">
            <li v-for="line in t.limits" :key="line" class="border-b border-border py-4"><p class="max-w-[72ch]">{{ line }}</p></li>
          </ul>
        </div>
      </section>

      <section class="relative border-t border-border bg-card" aria-labelledby="cta-title">
        <div class="wrap py-20 lg:py-24">
          <h2 id="cta-title" class="max-w-[14ch] text-balance text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{{ t.ctaTitle }}</h2>
          <p class="lead">{{ t.ctaText }}</p>
          <div class="mt-8 hidden flex-wrap gap-3 lg:flex">
            <ElfButton as-child size="lg"><NuxtLink :to="SIM_PATH">{{ t.open }}</NuxtLink></ElfButton>
            <ElfButton as-child size="lg" variant="outline"><a :href="swerveHref">{{ t.ctaExample }}</a></ElfButton>
          </div>
          <div class="mt-8 lg:hidden">
            <ElfButton as-child size="lg" class="h-auto min-h-12 whitespace-normal py-2"><a :href="swerveHref">{{ t.phoneOpen }}</a></ElfButton>
            <p class="mt-3 max-w-[52ch] text-sm text-muted-foreground">{{ t.phoneNote }}</p>
          </div>
        </div>
        <!-- A cut pair, conductors stripped, coming in from the edge of the window. -->
        <div class="cut absolute right-0 top-1/2 hidden w-[42%] -translate-y-1/2 gap-10 lg:grid" aria-hidden="true">
          <span class="bg-wire-red" /><span class="ml-16 bg-wire-black" />
        </div>
      </section>
    </main>

    <footer class="border-t border-border">
      <div class="wrap flex flex-wrap items-baseline gap-x-6 gap-y-3 py-8 text-sm text-muted-foreground">
        <span class="font-semibold text-foreground">ElectroWare</span>
        <span>{{ t.credit }}</span>
        <span>{{ t.licence }}</span>
        <a :href="REPO_URL" class="text-foreground underline underline-offset-4 sm:ml-auto">{{ t.github }}</a>
      </div>
    </footer>
  </div>
</template>

<style scoped>
@reference '~/assets/css/main.css';

.wrap { @apply mx-auto w-full max-w-7xl px-4 sm:px-6; }
.band { @apply py-16 lg:py-24; }
.h2 { @apply max-w-[22ch] text-balance text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl; }
.h3 { @apply text-xl font-semibold leading-7; }
.lead { @apply mt-4 max-w-[62ch] text-lg leading-relaxed text-muted-foreground; }

/* Wire pairs. Each box draws one conductor with its borders; black takes the canvas's outline colour, so it reads on both themes. */
.rail::before,
.rail::after,
.step::before,
.step::after,
.signal::before,
.signal::after {
  position: absolute;
  content: '';
  pointer-events: none;
  border: 0 solid var(--color-wire-red);
}
.rail::after,
.step::after { border-color: var(--color-wire-casing); }
.signal::before { border-color: var(--color-wire-yellow); }
.signal::after { border-color: var(--color-wire-green); }

.signal:not(:last-child)::before,
.signal:not(:last-child)::after { top: 36px; bottom: 0; left: 10px; border-left-width: 3px; }
.signal:not(:last-child)::after { left: 23px; }

@media (width < 64rem) {
  /* Stacked steps: the pair bridges the gap down to the next terminal. */
  .step:not(:last-child)::before,
  .step:not(:last-child)::after { top: 100%; left: 10px; height: 4rem; border-left-width: 3px; }
  .step:not(:last-child)::after { left: 23px; }
}

@media (width >= 64rem) {
  /* Along the top of each step: 1 to 2 and 3 to 4 straight across, 2 out past the clip's right edge. */
  .step:not(:last-child) > .rail::before,
  .step:not(:last-child) > .rail::after { top: 10px; left: 36px; right: -2.5rem; border-top-width: 3px; }
  .step:not(:last-child) > .rail::after { top: 23px; }
  .step:nth-child(2) > .rail::before { right: -21px; }
  .step:nth-child(2) > .rail::after { right: -8px; }

  /* 2 to 3: down the right side, back in the 6rem gap between the rows, and into terminal 3 from above. */
  .step:nth-child(2)::before { top: 10px; right: -21px; bottom: -56px; left: calc(-100% - 2.5rem + 23px); border-width: 0 3px 3px 0; }
  .step:nth-child(2)::after { top: 23px; right: -8px; bottom: -43px; left: calc(-100% - 2.5rem + 10px); border-width: 0 3px 3px 0; }
  .step:nth-child(3)::before { bottom: 100%; left: 23px; height: 43px; border-left-width: 3px; }
  .step:nth-child(3)::after { bottom: 100%; left: 10px; height: 56px; border-left-width: 3px; }

  /* From terminal 3 down and across into the phone, whose frame covers the end. */
  .signal:last-child::before { top: 36px; right: -13rem; bottom: 27px; left: 10px; border-width: 0 0 3px 3px; }
  .signal:last-child::after { top: 36px; right: -13rem; bottom: 40px; left: 23px; border-width: 0 0 3px 3px; }
}

.cut > span { position: relative; height: 16px; border-block: 2px solid var(--color-wire-casing); }
.cut > span::before { position: absolute; top: 3px; right: 100%; width: 3rem; height: 6px; content: ''; background: var(--color-wire-orange); }
</style>
