import { deviceMode } from '../../shared/device'

/** Size decides the layout (`compact`, `landscape`); the pointer decides `touch`. The two are independent. */
export function useDevice() {
  const compact = ref(false)
  const landscape = ref(true)
  const touch = ref(false)
  const coarse = window.matchMedia('(pointer: coarse)')
  // The same limits as deviceMode: a change of any of these can change its answer.
  const queries = [coarse, ...['(max-width: 1023.98px)', '(max-height: 499.98px)', '(orientation: portrait)'].map(q => window.matchMedia(q))]
  function update() {
    // Printing narrows the page: that must not swap the views mid-print.
    if (window.matchMedia('print').matches) return
    const mode = deviceMode(window.innerWidth, window.innerHeight)
    compact.value = mode.compact
    landscape.value = mode.landscape
    touch.value = coarse.matches
  }
  update()
  onMounted(() => queries.forEach(q => q.addEventListener('change', update)))
  onUnmounted(() => queries.forEach(q => q.removeEventListener('change', update)))
  return { compact, landscape, touch }
}
