import { useVueFlow } from '@vue-flow/core'

/**
 * Screen point -> flow point, unsnapped. Vue Flow's screenToFlowCoordinate snaps to the 16 px grid while snap-to-grid is
 * on, which moved the point a pin pick measures from by up to half a cell (a click on one pin took its neighbour).
 */
export function useFlowPoint(id?: string) {
  const { vueFlowRef, viewport } = useVueFlow(id)
  return (e: { clientX: number; clientY: number }) => {
    const r = vueFlowRef.value?.getBoundingClientRect()
    const { x, y, zoom } = viewport.value
    return { x: (e.clientX - (r?.left ?? 0) - x) / zoom, y: (e.clientY - (r?.top ?? 0) - y) / zoom }
  }
}
