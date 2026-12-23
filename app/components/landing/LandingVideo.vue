<script setup lang="ts">
// A silent loop captured from the app. It plays only while on screen; with reduced motion the still poster is shown.
// `fit` (classes for the picture itself) lets a narrow screen show a crop of a wide clip at a readable size.
const props = defineProps<{ src: string; width: number; height: number; alt: string; pauseLabel: string; playLabel: string; eager?: boolean; fit?: string }>()
const video = ref<HTMLVideoElement>()
const seen = ref(props.eager)
const paused = ref(false)
const still = ref(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
let visible = false
let observer: IntersectionObserver | undefined

// play() rejects when the browser blocks autoplay; the poster stays then.
const sync = () => { if (visible && !paused.value) video.value?.play().catch(() => {}); else video.value?.pause() }
onMounted(() => {
  if (!video.value) return
  observer = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    if (visible) seen.value = true
    nextTick(sync)
  }, { rootMargin: '100px' })
  observer.observe(video.value)
})
onBeforeUnmount(() => observer?.disconnect())
function toggle() {
  paused.value = !paused.value
  sync()
}
</script>

<template>
  <div class="relative border border-border bg-card">
    <img v-if="still" :src="`${src}.webp`" :alt="alt" :width="width" :height="height" :loading="eager ? 'eager' : 'lazy'" class="block h-auto w-full" :class="fit">
    <template v-else>
      <video
        ref="video" muted loop playsinline :preload="eager ? 'metadata' : 'none'" :poster="seen ? `${src}.webp` : undefined"
        :width="width" :height="height" :aria-label="alt" class="block h-auto w-full" :class="fit"
      >
        <source :src="`${src}.webm`" type="video/webm">
        <source :src="`${src}.mp4`" type="video/mp4">
      </video>
      <button type="button" class="absolute bottom-0 right-0 grid size-9 place-items-center border-l border-t border-border bg-background/90 text-foreground hover:bg-accent pointer-coarse:size-11" :aria-label="paused ? playLabel : pauseLabel" :title="paused ? playLabel : pauseLabel" @click="toggle">
        <svg viewBox="0 0 16 16" class="size-3.5" fill="currentColor" aria-hidden="true"><path v-if="paused" d="M4 2l10 6-10 6z" /><path v-else d="M3 2h4v12H3zM9 2h4v12H9z" /></svg>
      </button>
    </template>
  </div>
</template>
