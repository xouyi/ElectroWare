/** Fired on window to call off the drag under way (right-click or Esc): nothing of it is saved. */
export const CANCEL_DRAG = 'sim-cancel-drag'

/** Follows the pointer from a press on `e.currentTarget` until release; `step` gets the offset from the press in whole cells. */
export function follow(
  e: PointerEvent,
  cellAt: (e: PointerEvent) => { x: number; y: number },
  step: (dx: number, dy: number) => void,
  done: (moved: boolean) => void,
) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const start = cellAt(e)
  let moved = false
  const onMove = (ev: PointerEvent) => {
    const p = cellAt(ev)
    const dx = Math.round(p.x - start.x), dy = Math.round(p.y - start.y)
    moved ||= dx !== 0 || dy !== 0
    step(dx, dy)
  }
  const end = (commit: boolean) => {
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('lostpointercapture', cancel)
    window.removeEventListener(CANCEL_DRAG, cancel)
    done(commit && moved)
  }
  const up = () => end(true)
  const cancel = () => end(false)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', up)
  el.addEventListener('lostpointercapture', cancel)
  window.addEventListener(CANCEL_DRAG, cancel)
}
