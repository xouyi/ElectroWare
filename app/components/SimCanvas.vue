<script setup lang="ts">
import { toast } from '@xouyi/elfui'
import { ConnectionMode, VueFlow, useVueFlow } from '@vue-flow/core'
import type { Connection, Edge, EdgeMouseEvent, Node, NodeDragEvent } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { MiniMap } from '@vue-flow/minimap'
import { busColors } from '../../shared/canBus'
import { catalog } from '../../shared/catalog'
import { canConnect, defaultNoteSize, nodeBox, portFull, portPosition } from '../../shared/project'
import type { PortRef, ProjectNode } from '../../shared/project'
import { freeMxpHost, isMxpBoard, landed, mxpBoards } from '../../shared/mxp'
import { autoRoute, route, toPath } from '../../shared/route'
import { connected } from '../../shared/connected'
import { pinsInReach } from '../../shared/pinReach'
import { TAG_MIN_ZOOM, chipSummaries, layoutTags, tagLength, tagText } from '../../shared/virtual'
import type { Tag, TagEnd } from '../../shared/virtual'
import { calloutText, hasFocus, itemFocus } from '../../shared/guideFocus'
import { EXAMPLES } from '../../shared/examples'
import type { Project } from '../../shared/project'
import { dropRefusal, moveEnd, spliceDevice, spliceName } from '../../shared/splice'
import { wireColorName } from '../../shared/wire'
import { elbow, simplify } from '../../shared/wireEdit'
import { portName, wireInfo } from '../../shared/wireInfo'
import type { Pt } from '../../shared/route'
import { pinSizes } from '../utils/pins'
import type { MenuTarget } from '../utils/menuTarget'
import { useWireRouter, wireEnd } from '../utils/wireRouter'
import { useFlowPoint } from '../utils/flowPoint'
import { CANCEL_DRAG } from '../utils/pointerFollow'
import type { BoxOf } from '../utils/wireRouter'
import DeviceNode from './DeviceNode.vue'
import type { DeviceData } from './DeviceNode.vue'
import WireEdge from './WireEdge.vue'
import type { WireData } from './WireBody.vue'
import NoteLayer from './NoteLayer.vue'
import ZoneLayer from './ZoneLayer.vue'
import SimMenu from './SimMenu.vue'
import SelectionBar from './SelectionBar.vue'
import type { ZoneDrag } from './ZoneLayer.vue'

const CELL = 16
// Read only (the phone's guide thumbnail): nothing on it can be touched or typed at; it only follows the guide.
// `slim` (a phone): no legend, minimap or shortcuts, and finger-sized view controls.
const props = defineProps<{ readonly?: boolean; slim?: boolean }>()
const { project, selection, findings, splice, addNode, addZone, addNote, moveNode, rotateNode, gesture, deleteSelection, connect, undo, redo, newProject, picked, pick, toggle, nudge, moveGroup, reconnect, cancelGesture, copySelection, paste, duplicate, isolation, bright, exitIsolation, toggleIsolation, toggleIsolated } = useProject()
const { screenToFlowCoordinate, setCenter, setViewport, findNode, fitView, fitBounds, zoomIn, zoomOut, viewport } = useVueFlow('sim')
const { armed, editing, virtualMode, multiSelect, panel } = useDraw()
// A coarse pointer: larger reach, long-press for the menu, buttons where there would be keys.
const { touch } = useDevice()
provide('sim-touch', touch)
// A finger on a phone: the canvas is too short for the drawing banner's sentence.
const tight = computed(() => !!props.slim && touch.value)
// Multi-select mode (the compact shell's rail): a tap on a part adds it, a drag on empty canvas draws the box.
const multi = computed(() => !!props.slim && multiSelect.value)
const MIN_ZOOM = computed(() => (props.slim ? 0.1 : 0.2)), MAX_ZOOM = 4
const { unit } = useSettings()
const { open: guideOpen, steps: guideSteps, index: guideIndex, current: guideCurrent, done: guideDone, focusTick, step: guideStep } = useGuide()

const root = ref<HTMLElement>()
// The parts of a multiple selection (Shift+click, Shift+drag, Ctrl+A); Vue Flow drags every selected part together.
const groupIds = computed(() => new Set(selection.value.nodeIds))
const focused = ref<string>()
const flagged = computed(() => ({
  nodes: new Set(findings.value?.flatMap(f => f.nodeIds)),
  wires: new Set(findings.value?.flatMap(f => f.wireIds)),
}))

// The guide lights one item at a time (strong glow); the rest of its step gets a faint outline and everything else fades back.
// The red outline is for validation findings.
const highlight = computed(() => {
  const real = guideOpen.value && guideSteps.value[0]?.id !== 'empty'
  const s = real ? guideSteps.value[Math.min(guideIndex.value, guideSteps.value.length - 1)] : undefined
  const f = real ? itemFocus(guideCurrent.value, project.value) : itemFocus(undefined, project.value)
  const doneWires = new Set(real ? guideSteps.value.flatMap(st => st.items).filter(i => i.wireId && guideDone.value.has(i.id)).map(i => i.wireId!) : [])
  return { nodes: new Set(s?.nodeIds), wires: new Set(s?.wireIds), active: real && hasFocus(guideCurrent.value), current: f, curNodes: new Set(f.nodeIds), curWires: new Set(f.wireIds), doneWires }
})

// What the one selected part is wired to gets the guide's faint outline; with the guide open the guide wins.
const linked = computed(() => (!guideOpen.value && selection.value.nodeId ? connected(project.value, selection.value.nodeId) : undefined))

// The guide owns dimming, so opening it ends the isolated view.
watch(guideOpen, open => open && exitIsolation(), { immediate: true })

// Pan/zoom to the current item when it changes, unless the user has just panned or zoomed the view themselves
// (a real move of the view: Vue Flow's move event with a source event; a plain click does not count).
let lastUserMove = 0
const onMove = ({ event }: { event: { sourceEvent?: unknown } | WheelEvent }) => { if ('sourceEvent' in event ? event.sourceEvent : true) lastUserMove = Date.now() }
/** Resolves once the canvas box has kept its size for two frames (the guide column opening or closing resizes it). */
async function settled() {
  let last = ''
  for (let i = 0; i < 30; i++) {
    // A frame, or 100 ms where frames do not come (a tab in the background): the fit must not wait forever.
    await new Promise<void>((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100) })
    const r = root.value?.getBoundingClientRect()
    const k = r ? `${r.width}x${r.height}` : ''
    if (k === last) return
    last = k
  }
}
// The guide is built only while it is open: reading the current item would build it on every edit.
watch([() => (guideOpen.value ? guideCurrent.value?.id : undefined), focusTick, guideOpen], async ([, tick, open], [, oldTick]) => {
  if (!open || (tick === oldTick && Date.now() - lastUserMove < 2000)) return
  await settled()
  showCurrent()
}, { flush: 'post' })
function showCurrent() {
  const ids = highlight.value.current.nodeIds
  // A virtual wire: its two ends with their tags, which reach past the parts.
  const tagged = highlight.value.current.wireIds.flatMap(id => tags.value.get(id) ?? [])
  if (tagged.length) fitRects([...boxes.value.filter(b => ids.includes(b.id)), ...tagged.map(t => t.rect)], props.readonly ? 0.1 : 0.2, 1.5)
  else if (ids.length) fitView({ nodes: ids, padding: props.readonly ? 0.15 : 0.4, maxZoom: 1.5, duration: 400 })
  else if (props.readonly) fitAll()
}
// The thumbnail has no first change to react to, and a project opened from a link replaces what it shows.
if (props.readonly) {
  onMounted(() => setTimeout(showCurrent, 300))
  watch(() => project.value.name, async () => { await nextTick(); await settled(); showCurrent() })
}

// Opacity of what is not in view: far lower while isolated, so the isolated set stands out. What is selected (just
// added, or clicked) is never dimmed by isolation.
const DIM = 0.35, ISO_DIM = 0.18
function nodeDim(id: string): number | undefined {
  if (bright.value && !bright.value.nodes.has(id) && selection.value.nodeId !== id && !groupIds.value.has(id)) return ISO_DIM
  return highlight.value.active && !highlight.value.nodes.has(id) && !highlight.value.curNodes.has(id) ? DIM : undefined
}
function wireDim(id: string): number | undefined {
  if (drawing.value?.moving?.id === id) return DIM
  if (bright.value && !bright.value.wires.has(id) && selection.value.wireId !== id) return ISO_DIM
  return highlight.value.active && !highlight.value.wires.has(id) && !highlight.value.curWires.has(id) ? DIM : undefined
}

// Parts inside a zone being moved ride along until the drop commits the move.
const zoneDrag = ref<ZoneDrag | null>(null)
/**
 * The previous data object of a node or wire when nothing in it changed (fields compared by identity, arrays by
 * content), so moving one part does not re-render every other part and wire on the canvas.
 */
function stable<T extends object>(cache: Map<string, T>, id: string, next: T): T {
  const old = cache.get(id)
  const same = old && Object.keys(next).every((k) => {
    const a = old[k as keyof T], b = next[k as keyof T]
    return a === b || (Array.isArray(a) && Array.isArray(b) && JSON.stringify(a) === JSON.stringify(b))
  })
  if (same) return old
  cache.set(id, next)
  return next
}
const nodeData = new Map<string, DeviceData>()
// Vue Flow copies each node object onto its own (Object.assign): a fresh but equal position object would still count as a
// change on every part and redraw every part and wire.
const nodePos = new Map<string, { x: number; y: number }>()
const nodeObjs = new Map<string, Node<DeviceData> & { selected: boolean }>()
const edgeObjs = new Map<string, Edge<WireData> & { selected: boolean }>()
/** The previous list when every item is the same object: Vue Flow then gets no new nodes or edges and redraws nothing. */
const sameList = <T>(old: T[] | undefined, next: T[]) => (old && old.length === next.length && old.every((x, i) => x === next[i]) ? old : next)
const wireData = new Map<string, WireData>()
const nodes = computed<Node<DeviceData>[]>(old => sameList(old, project.value.nodes.map(n => stable(nodeObjs, n.id, {
  id: n.id,
  type: 'device',
  // A navX2 sits on the roboRIO: it stays on top, also while the roboRIO is selected (Vue Flow lifts that by 1000).
  zIndex: catalog[n.device]?.role === 'mxp_board' ? 1001 : 0,
  position: stable(nodePos, n.id, zoneDrag.value?.nodes.has(n.id)
    ? { x: (n.x + zoneDrag.value.dx) * CELL, y: (n.y + zoneDrag.value.dy) * CELL }
    : { x: n.x * CELL, y: n.y * CELL }),
  selected: selection.value.nodeId === n.id || groupIds.value.has(n.id),
  data: stable(nodeData, n.id, {
    node: n, def: catalog[n.device]!, focused: focused.value === n.id, flagged: flagged.value.nodes.has(n.id), highlighted: highlight.value.nodes.has(n.id) || !!linked.value?.nodes.has(n.id),
    current: highlight.value.curNodes.has(n.id),
    shine: !!isolation.value?.has(n.id),
    dimmed: nodeDim(n.id),
    ends: highlight.value.current.ends.filter(e => e.ref[0] === n.id).map(e => ({ port: e.ref[1], n: e.n })),
    callout: !props.readonly && guideOpen.value && guideCurrent.value && !highlight.value.current.wireIds.length && highlight.value.current.nodeIds[0] === n.id ? calloutText(guideCurrent.value, unit.value, uiLang.value) : undefined,
  }),
}))))

// Part bodies for wire routing, kept as the same array until a part moves, turns, appears or goes.
const boxes = computed((old?: BoxOf[]) => {
  const v = project.value.nodes.flatMap((n) => {
    const def = catalog[n.device]
    if (!def) return []
    const turned = n.rotation === 90 || n.rotation === 270
    return [{ id: n.id, x: n.x * CELL, y: n.y * CELL, w: (turned ? def.height : def.width) * CELL, h: (turned ? def.width : def.height) * CELL }]
  })
  return old && JSON.stringify(old) === JSON.stringify(v) ? old : v
})

// A finger drags: routing waits for the drop (a phone cannot route every step of it). A mouse keeps live routes.
const partDrag = ref(false)
const { routes, snapshot } = useWireRouter(project, boxes, findNode, computed(() => touch.value && (partDrag.value || !!zoneDrag.value?.nodes.size)))
provide('sim-routes', routes)

// Stubs and tags of the virtual wires, laid out together so those on neighbouring pins stay apart. They follow a drag.
// The words change with the project only, not with every step of a drag.
const tagTexts = computed(() => new Map(project.value.wires.filter(w => w.virtual).map(w => [w.id, [tagText(project.value, w.to, uiLang.value), tagText(project.value, w.from, uiLang.value)] as const])))
const drawnTags = new Map<string, { key: string; pair: [DrawnTag, DrawnTag] }>()
const tags = computed(() => {
  const ends: TagEnd[] = []
  for (const w of project.value.wires) {
    if (!w.virtual) continue
    const a = findNode(w.from[0]), b = findNode(w.to[0])
    if (!a || !b) continue
    for (const [i, node, ref] of [[0, a, w.from], [1, b, w.to]] as const) {
      const e = wireEnd(node, ref[1]), text = tagTexts.value.get(w.id)![i]
      ends.push({ key: `${w.id}|${i}`, node: ref[0], pin: e.p, dir: e.dir, box: e.box, length: tagLength(text) })
    }
  }
  const laid = layoutTags(ends)
  const out = new Map<string, [DrawnTag, DrawnTag]>()
  for (const [id, [from, to]] of tagTexts.value) {
    const s = laid.get(`${id}|0`), t = laid.get(`${id}|1`)
    if (!s || !t) continue
    const pair: [DrawnTag, DrawnTag] = [{ ...s, text: from }, { ...t, text: to }]
    // The same object while nothing about it changed, so only the wires whose tags moved are drawn again.
    const key = JSON.stringify(pair), old = drawnTags.get(id)
    if (old?.key !== key) drawnTags.set(id, { key, pair })
    out.set(id, drawnTags.get(id)!.pair)
  }
  return out
})
type DrawnTag = Tag & { text: string }
provide('sim-tags', tags)
// Zoomed out, the tags give way to one chip per part, drawn at screen size.
const compact = computed(() => viewport.value.zoom < TAG_MIN_ZOOM)
const summaries = computed(() => chipSummaries(project.value, uiLang.value))
const chips = computed(() => (compact.value ? summaries.value : []).flatMap((c) => {
  const n = findNode(c.node), port = project.value.wires.find(w => w.id === c.wires[0])
  if (!n || !port) return []
  const { box } = wireEnd(n, port.from[0] === c.node ? port.from[1] : port.to[1])
  const chosen = c.wires.some(id => id === selection.value.wireId || highlight.value.curWires.has(id) || linked.value?.wires.has(id))
  return [{
    ...c, x: box.x + box.w / 2, y: box.y,
    flagged: c.wires.some(id => flagged.value.wires.has(id)),
    chosen,
    dimmed: nodeDim(c.node),
  }]
}))

const edges = computed<Edge<WireData>[]>((old) => {
  const pairCount = new Map<string, number>()
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
  for (const w of project.value.wires) pairCount.set(key(w.from[0], w.to[0]), (pairCount.get(key(w.from[0], w.to[0])) ?? 0) + 1)
  const seen = new Map<string, number>()
  return sameList(old, project.value.wires.map((w) => {
    const k = key(w.from[0], w.to[0])
    const i = seen.get(k) ?? 0
    seen.set(k, i + 1)
    return stable(edgeObjs, w.id, {
      id: w.id,
      type: 'wire',
      // Vue Flow's default is English and names internal ids.
      ariaLabel: L('Kablo', 'Wire'),
      source: w.from[0],
      sourceHandle: w.from[1],
      target: w.to[0],
      targetHandle: w.to[1],
      selected: selection.value.wireId === w.id,
      // Above every node (a selected node sits at 1000) so the last pixels of a wire inside a device body stay visible.
      zIndex: highlight.value.curWires.has(w.id) ? 2100 : bright.value?.wires.has(w.id) ? 2060 : w.virtual ? 2050 : 2000,
      data: stable(wireData, w.id, { wire: w, lane: i - (pairCount.get(k)! - 1) / 2, selected: selection.value.wireId === w.id || chooser.value?.peek === w.id || spliceHover.value === w.id, flagged: flagged.value.wires.has(w.id), highlighted: highlight.value.wires.has(w.id) || !!linked.value?.wires.has(w.id),
        current: highlight.value.curWires.has(w.id), done: highlight.value.doneWires.has(w.id),
        dimmed: wireDim(w.id),
        isoLine: !!w.virtual && !!bright.value?.wires.has(w.id),
        callout: !props.readonly && highlight.value.curWires.has(w.id) && guideCurrent.value ? calloutText(guideCurrent.value, unit.value, uiLang.value) : undefined }),
    })
  }))
})

// Clip for every wire's hit path: the plane minus a disc at each pin (see WireEdge).
const pinHoles = computed(() => ['M-1e6,-1e6 H1e6 V1e6 H-1e6 Z', ...project.value.nodes.flatMap((n) => {
  const def = catalog[n.device]
  if (!def) return []
  const sizes = pinSizes(def, CELL)
  return def.ports.map((port) => {
    const q = portPosition(n, def, port.id)
    const r = sizes.get(port.id)! / 2 + 1
    return `M${q.x * CELL - r},${q.y * CELL} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0`
  })
})].join(' '))

const portOf = (nodeId: string, portId?: string | null) => {
  const n = project.value.nodes.find(x => x.id === nodeId)
  return n && portId ? catalog[n.device]?.ports.find(p => p.id === portId) : undefined
}

// Vue Flow also runs this on every edge it is given: an existing wire is valid even though it fills its terminals.
function isValidConnection(c: Connection | Edge) {
  if ('id' in c && project.value.wires.some(w => w.id === c.id)) return true
  const a = portOf(c.source, c.sourceHandle), b = portOf(c.target, c.targetHandle)
  return !!a && !!b && !(c.source === c.target && a.id === b.id) && canConnect(a, b)
    && !portFull(project.value, [c.source, a.id]) && !portFull(project.value, [c.target, b.id])
}

function onConnect(c: Connection) {
  linkDrop.value = undefined
  if (!cancelled && isValidConnection(c)) connect([c.source, c.sourceHandle!], [c.target, c.targetHandle!], [], undefined, virtualMode.value)
}

// Drawing a wire by clicks: click a pin, click the canvas for each corner (half-cell grid), click a pin to finish.
// The pin nearest the cursor (within pinReach on screen) is taken when it is compatible. Esc or right-click cancels,
// Backspace drops the last corner. Dragging from pin to pin still makes an automatically routed wire.
// `steps` counts the points each click added (a click may add an elbow plus the corner), so Backspace undoes a whole click.
// `wire` is a wire under the pointer that a click would splice and end on (ok: it takes this wire kind and a WAGO fits);
// `style` is the colour and gauge a branch from a splice keeps. `moving`: not a new wire but that end of an existing one
// being dragged; `from` is then its other end.
interface Drawing { from: PortRef; corners: Pt[]; steps: number[]; cursor: Pt; client: Pt; target?: PortRef; near?: PortRef; wire?: { id: string; at: Pt; ok: boolean; text: string }; style?: { awg: number; color: string }; moving?: { id: string; end: 'from' | 'to' } }
const drawing = ref<Drawing | null>(null)
// A new wire follows the mode; a dragged end keeps its wire's own kind. Virtual ones take no corners.
const drawingVirtual = computed(() => {
  const d = drawing.value
  if (!d) return false
  return d.moving ? !!project.value.wires.find(w => w.id === d.moving!.id)?.virtual : virtualMode.value
})
// DeviceNode dims incompatible pins and lights the one a click would take.
provide('sim-draw', drawing)
// The pin a click would start a wire from while none is being drawn (DeviceNode lights it).
const hoverPin = ref<PortRef | null>(null)
provide('sim-hover', hoverPin)
// Set when a press landed within reach of a pin: the click that follows starts a wire and must not select the part.
let pressedPin: PortRef | undefined
let down: { x: number; y: number } | undefined
// Shift, Ctrl or Cmd held: a click adds to the selection (or takes out), Shift+drag on empty canvas draws a selection box.
const mod = (e: MouseEvent | KeyboardEvent) => e.shiftKey || e.ctrlKey || e.metaKey
// The press toggled a part in the selection: the drag stop and click that follow must not select it alone.
let modPress = false
// The click that ends a selection box is not a click on the canvas.
let swallowClick = false
const snapHalf = (v: number) => Math.round(v / (CELL / 2)) * (CELL / 2)
const flowAt = useFlowPoint('sim')
function handleAt(target: EventTarget | null): PortRef | undefined {
  const h = (target as Element | null)?.closest?.('.vue-flow__handle')
  const nodeId = h?.closest('.vue-flow__node')?.getAttribute('data-id')
  const port = h?.getAttribute('data-handleid')
  return nodeId && port ? [nodeId, port] : undefined
}
const allPins = computed(() => project.value.nodes.flatMap((n) => {
  const def = catalog[n.device]
  return def ? def.ports.map(port => ({ ref: [n.id, port.id] as PortRef, ...(({ x, y }) => ({ x: x * CELL, y: y * CELL }))(portPosition(n, def, port.id)) })) : []
}))
function fits(from: PortRef, to: PortRef) {
  const m = drawing.value?.moving
  return m ? !!moveEnd(project.value, m.id, m.end, to) : isValidConnection({ source: from[0], sourceHandle: from[1], target: to[0], targetHandle: to[1] } as Connection)
}
/** The project as the wire in hand sees it: without the wire whose end is being dragged. */
function inHand() {
  const id = drawing.value?.moving?.id
  return id ? { ...project.value, wires: project.value.wires.filter(w => w.id !== id) } : project.value
}
/** Pins within reach of a flow point, nearest first; `under` is the event target, for the finger-on-a-part rule. */
function pinsAt(at: Pt, under?: EventTarget | null) {
  const id = (under as Element | null)?.closest?.('.vue-flow__node')?.getAttribute('data-id')
  const b = touch.value && id ? boxes.value.find(x => x.id === id) : undefined
  return pinsInReach(allPins.value, at, viewport.value.zoom, touch.value, b && { x: b.x + b.w / 2, y: b.y + b.h / 2 })
}
/**
 * Nearest compatible pin in reach of the flow point as `target` (the nearest pin of any kind as `near`).
 * Distance decides, not the element under the pointer: enlarged neighbouring pins overlap, and the one drawn on top is
 * not always the one the user aims at. The pin under the pointer counts only when no pin centre is in reach (a big pin
 * at high zoom).
 */
function pinNear(from: PortRef, at: Pt, under?: PortRef, el?: EventTarget | null): { target?: PortRef; near?: PortRef } {
  const ranked = pinsAt(at, el)
  const ok = ranked.find(q => fits(from, q.ref))?.ref ?? (!ranked.length && under && fits(from, under) ? under : undefined)
  return { target: ok, near: ranked[0]?.ref ?? under }
}
/** Nearest pin in reach of a flow point to start a wire from: a free one before a full neighbour. */
function pinAt(at: Pt, el?: EventTarget | null): PortRef | undefined {
  const ranked = pinsAt(at, el)
  return (ranked.find(q => !portFull(project.value, q.ref)) ?? ranked[0])?.ref
}
// A finger covers several pins of a dense header: with more than one in reach the tap asks which.
const pinChooser = ref<{ x: number; y: number; refs: PortRef[]; pick: (ref: PortRef) => void } | null>(null)
function choosePin(e: MouseEvent, refs: PortRef[], done: (ref: PortRef) => void) {
  if (!touch.value || refs.length < 2) return false
  const r = root.value!.getBoundingClientRect()
  pinChooser.value = { x: e.clientX - r.left + 8, y: e.clientY - r.top + 8, refs, pick: (ref) => { pinChooser.value = null; done(ref) } }
  return true
}
/** Why a click on `to` would not finish the wire, in the words the tag shows. */
function refusal(from: PortRef, to: PortRef): string {
  if (from[0] === to[0] && from[1] === to[1]) return L('başlangıç ucu', 'start pin')
  const a = portOf(from[0], from[1]), b = portOf(to[0], to[1])
  if (a && b && !canConnect(a, b)) return 'uyumsuz'
  return portFull(inHand(), to) ? 'dolu' : 'uyumsuz'
}
// Panels floating over the canvas (wire list, view controls, empty-state card) are not the canvas underneath.
const onOverlay = (e: Event) => !!(e.target as Element | null)?.closest?.('[data-overlay]')
// A virtual wire's tag names one wire: a click on it means that wire, not a nearby pin or the wires beside it.
const onTag = (e: Event) => !!(e.target as Element | null)?.closest?.('[data-tag] rect')
// Pointers down on the canvas, two of them in a pinch: the part animations hold meanwhile (main.css).
// An attribute set by hand: a bound class would re-render the whole canvas on every press.
const pointers = new Set<number>()
function holdAnimations(e: PointerEvent) {
  pointers.add(e.pointerId)
  root.value!.toggleAttribute('data-pressed', true)
}
function resumeAnimations(e?: Event) {
  if (e && 'pointerId' in e) pointers.delete((e as PointerEvent).pointerId)
  else pointers.clear()
  if (!pointers.size) root.value?.removeAttribute('data-pressed')
}
function onPointerDownCapture(e: PointerEvent) {
  holdAnimations(e)
  // A drag whose stop never came must not swallow later undo steps.
  // A second finger is a pinch (see onTouchStart), never a press of its own.
  if (!e.isPrimary) { e.stopPropagation(); return }
  dragNode = undefined
  partDrag.value = false
  gesture(false)
  swallowClick = false
  if (onOverlay(e)) { pressedPin = undefined; down = undefined; return }
  down = { x: e.clientX, y: e.clientY }
  modPress = false
  if (e.button === 0) {
    held = true
    cancelled = false
    restoreRoutes = snapshot()
  }
  const t = e.target as Element | null
  const nodeId = t?.closest?.('.vue-flow__node')?.getAttribute('data-id') ?? undefined
  // A press outside the pin list only closes it.
  if (pinChooser.value) { pinChooser.value = null; swallowClick = true }
  if (multi.value && !drawing.value && e.button === 0) {
    pressedPin = undefined
    // The release toggles the part; the drag stop must not select it alone.
    if (nodeId) { modPress = true; toggleOnTap(nodeId, e) }
    else if (!t?.closest?.('.sim-note, .sim-zone, .sim-zone-head')) startBox(e)
    return
  }
  if (!drawing.value && e.button === 0 && mod(e)) {
    pressedPin = undefined
    if (nodeId) {
      modPress = true
      if (isolation.value) toggleIsolated(nodeId)
      else toggle([nodeId])
      return
    }
    if (e.shiftKey && !t?.closest?.('.sim-note, .sim-zone, .sim-zone-head')) { startBox(e); return }
  }
  // A plain press on a part outside the group lets the group go first, so only that part is dragged.
  if (nodeId && e.button === 0 && selection.value.nodeIds && !groupIds.value.has(nodeId)) selection.value = {}
  pressedPin = drawing.value || onTag(e) ? undefined : pinAt(flowAt(e), e.target) ?? handleAt(e.target)
  // A press near a pin (not on it) belongs to the wire: cancelling the pointerdown suppresses the mouse events Vue Flow
  // starts a part drag from, so the click that follows starts the wire and the part stays put.
  if (pressedPin && !handleAt(e.target) && e.button === 0) e.preventDefault()
  // While drawing, a pin press must not start Vue Flow's own drag connection.
  if (drawing.value && handleAt(e.target)) e.stopPropagation()
}
/** Toggles on release, not on click: the browser gives no click for a tap that follows a box drag. */
function toggleOnTap(id: string, from: PointerEvent) {
  const end = (e: PointerEvent) => {
    if (e.pointerId !== from.pointerId) return
    window.removeEventListener('pointerup', end, true)
    window.removeEventListener('pointercancel', end, true)
    if (e.type === 'pointercancel' || cancelled || Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 8) return
    if (isolation.value) toggleIsolated(id)
    else toggle([id])
  }
  window.addEventListener('pointerup', end, true)
  window.addEventListener('pointercancel', end, true)
}
function onClickCapture(e: MouseEvent) {
  if (swallowClick || cancelled) {
    swallowClick = false
    e.stopPropagation()
    e.preventDefault()
    return
  }
  if (onOverlay(e)) return
  // Multi-select: parts were toggled on release; the click must not select one alone.
  if (multi.value && !drawing.value && (e.target as Element | null)?.closest?.('.vue-flow__node')) {
    e.stopPropagation()
    return
  }
  if (!drawing.value && (mod(e) || onTag(e))) return
  // A press near a pin tolerates a slightly longer slip than a plain click.
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > (pressedPin ? 10 : 4)) return
  const h = handleAt(e.target)
  const d = drawing.value
  if (!d) {
    // The pin found at the press wins, so a slip of a few px before release still starts the wire from it.
    const from = pressedPin ?? pinAt(flowAt(e), e.target) ?? h
    if (!from) return
    e.stopPropagation()
    e.preventDefault()
    hoverPin.value = null
    const at = flowAt(e), client = { x: e.clientX, y: e.clientY }
    const start = (ref: PortRef) => { drawing.value = { from: ref, corners: [], steps: [], cursor: at, client } }
    const free = pinsAt(at, e.target).map(q => q.ref).filter(q => !portFull(project.value, q))
    if (!choosePin(e, free, start)) start(from)
    return
  }
  e.stopPropagation()
  e.preventDefault()
  const at = flowAt(e)
  // No hover with a finger: the tap itself aims the preview, the target and the wire to splice.
  if (touch.value) aim(e)
  const { target } = pinNear(d.from, at, h, e.target)
  const virtual = virtualMode.value
  const corners = virtual ? [] : d.corners.map((p): [number, number] => [p.x / CELL, p.y / CELL])
  const finish = (ref: PortRef) => {
    connect(d.from, ref, corners, d.style, virtual)
    drawing.value = null
  }
  if (choosePin(e, pinsAt(at, e.target).map(q => q.ref).filter(q => fits(d.from, q)), finish)) return
  if (target) {
    finish(target)
    return
  }
  // Ending on a wire: splice it with a WAGO and end the new wire on the connector (one undo step). A refused wire does nothing.
  if (d.wire) {
    if (d.wire.ok && splice(d.wire.id, routeOf, d.wire.at, { from: d.from, corners, virtual })) drawing.value = null
    return
  }
  if (h || virtual) return
  const c = { x: snapHalf(at.x), y: snapHalf(at.y) }
  const l = draw.value?.last
  if (!l || (l.x === c.x && l.y === c.y)) return
  const el = elbow(l, c)
  d.corners.push(...(el ? [el] : []), c)
  d.steps.push(el ? 2 : 1)
}
/** Takes back the last corner click (Backspace, or the banner's button). */
function undoCorner() {
  drawing.value?.corners.splice(-(drawing.value.steps.pop() ?? 1))
}
// Where Ctrl+V pastes: the pointer, while it is over the canvas (flow px).
let pointer: Pt | undefined
function onPointerMove(e: PointerEvent) {
  pointer = onOverlay(e) ? undefined : flowAt(e)
  if (onOverlay(e)) { hoverPin.value = null; return }
  const d = drawing.value
  // A finger moving the view must not drag the preview along: it stays at the last tap.
  if (d && !d.moving && touch.value) return
  if (!d) {
    if (linking) followLink(e)
    const q = e.buttons || onTag(e) ? undefined : pinAt(flowAt(e)) ?? handleAt(e.target)
    if (q?.[0] !== hoverPin.value?.[0] || q?.[1] !== hoverPin.value?.[1]) hoverPin.value = q ?? null
    return
  }
  aim(e)
}
function aim(e: MouseEvent) {
  const d = drawing.value!
  d.cursor = flowAt(e)
  d.client = { x: e.clientX, y: e.clientY }
  const { target, near } = pinNear(d.from, d.cursor, handleAt(e.target), e.target)
  if (d.target?.[0] !== target?.[0] || d.target?.[1] !== target?.[1]) d.target = target
  d.near = near
  // A wire under the pointer, with no pin in reach, can be ended on.
  const id = !target && !near ? wiresAt(e.clientX, e.clientY).find(i => i !== d.moving?.id) : undefined
  if (id !== d.wire?.id) d.wire = id ? wireTarget(d.from, id, d.cursor) : undefined
  else if (d.wire) d.wire.at = d.cursor
}
/** What ending on wire `id` would do for a wire that starts at `from`: splice and end there, or why not. */
function wireTarget(from: PortRef, id: string, at: Pt): Drawing['wire'] {
  const p = inHand(), w = p.wires.find(x => x.id === id)
  if (!w) return undefined
  const why = dropRefusal(p, from, id, uiLang.value)
  const dev = why ? undefined : spliceDevice(p, w)
  return { id, at, ok: !!dev, text: dev ? L(`ek yap: ${spliceName(dev)}`, `splice: ${spliceName(dev)}`) : why! }
}
/** The drawn route; for a virtual wire, which has none, the plain path between its pins (where a splice then lands). */
function routeOf(id: string): Pt[] | undefined {
  const w = project.value.wires.find(x => x.id === id)
  if (!w?.virtual) return routes.value.get(id)
  const a = findNode(w.from[0]), b = findNode(w.to[0])
  if (!a || !b) return undefined
  const s = wireEnd(a, w.from[1]), t = wireEnd(b, w.to[1])
  return route(s.p, s.dir, t.p, t.dir)
}
provide('sim-route-of', routeOf)

// A wire dragged out of a pin (Vue Flow's own connection drag) and let go on a wire splices it, as a click there does.
let linking: { from: PortRef; x: number; y: number } | undefined
const linkDrop = ref<Drawing['wire'] & { client: Pt }>()
function onConnectStart({ nodeId, handleId, event }: { nodeId?: string; handleId?: string | null; event?: MouseEvent | TouchEvent }) {
  if (nodeId && handleId && event && 'clientX' in event) linking = { from: [nodeId, handleId], x: event.clientX, y: event.clientY }
}
function followLink(e: PointerEvent) {
  const l = linking!
  // A press that barely moved is the click that starts a wire.
  if (Math.hypot(e.clientX - l.x, e.clientY - l.y) <= 10) return
  const at = flowAt(e)
  const { target, near } = pinNear(l.from, at, handleAt(e.target))
  const id = !target && !near ? wiresAt(e.clientX, e.clientY)[0] : undefined
  const t = id ? wireTarget(l.from, id, at) : undefined
  linkDrop.value = t && { ...t, client: { x: e.clientX, y: e.clientY } }
}
function onConnectEnd() {
  const from = linking?.from, t = linkDrop.value
  linking = linkDrop.value = undefined
  if (!from || !t?.ok || cancelled) return
  swallowNextClick()
  splice(t.id, routeOf, t.at, { from, virtual: virtualMode.value })
}

// Dragging an end of the chosen wire: the same preview, targets and tag as drawing, from the end that stays.
function dragEnd(wireId: string, end: 'from' | 'to', e: PointerEvent) {
  const w = project.value.wires.find(x => x.id === wireId)
  if (!w || e.button !== 0) return
  const move = (ev: PointerEvent) => {
    if (cancelled || drawing.value || Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) <= 4) return
    drawing.value = { from: w[end === 'from' ? 'to' : 'from'], moving: { id: wireId, end }, corners: [], steps: [], cursor: flowAt(ev), client: { x: ev.clientX, y: ev.clientY } }
    onPointerMove(ev)
  }
  const stop = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', abort)
    window.removeEventListener(CANCEL_DRAG, abort)
  }
  const up = (ev: PointerEvent) => {
    stop()
    const d = drawing.value
    if (!d?.moving) return
    drawing.value = null
    swallowNextClick()
    // Let go outside the canvas, or on nothing: the wire stays as it was.
    if (!root.value?.contains(ev.target as Element)) return
    if (d.target) reconnect(wireId, end, d.target)
    else if (d.wire?.ok) splice(d.wire.id, routeOf, d.wire.at, { move: d.moving })
  }
  const abort = () => { stop(); drawing.value = null }
  window.addEventListener(CANCEL_DRAG, abort)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', abort)
}
provide('sim-end-drag', dragEnd)
function swallowNextClick() {
  swallowClick = true
  setTimeout(() => { swallowClick = false })
}
// The wire a click or drop would splice lights up like a chosen one.
const spliceHover = computed(() => {
  const t = drawing.value?.wire ?? linkDrop.value
  return t?.ok ? t.id : undefined
})
function cancelDraw(e: Event) {
  if (!drawing.value) return
  e.preventDefault()
  drawing.value = null
}

// Right-click menu: what is under the pointer decides its items. While a wire is being drawn (or a zone or note is armed)
// right-click keeps its old meaning (cancel) and opens no menu; the trigger is disabled then.
const menuTarget = ref<MenuTarget | null>(null)
const menuOpen = ref(false)
let menuClient: Pt = { x: 0, y: 0 }
function onContextMenuCapture(e: MouseEvent) {
  cancelDraw(e)
  if (drawing.value || armed.value) return
  if (onOverlay(e)) { e.preventDefault(); return }
  const el = (e.target as Element | null)?.closest?.('.vue-flow__edge, .vue-flow__node, .sim-note, .sim-zone, .sim-zone-head')
  const id = el?.getAttribute('data-id') ?? undefined
  const at = flowAt(e)
  menuClient = { x: e.clientX, y: e.clientY }
  chooser.value = null
  if (!el || !id) { menuTarget.value = { kind: 'canvas', at }; return }
  const s = selection.value
  // An unselected object is selected first; one that is part of the selection keeps the whole selection.
  if (el.classList.contains('vue-flow__edge')) { select({ wireId: id }); menuTarget.value = { kind: 'wire', id, at } }
  else if (el.classList.contains('vue-flow__node')) {
    if (s.nodeId !== id && !groupIds.value.has(id)) select({ nodeId: id })
    menuTarget.value = { kind: 'node', id, at }
  }
  else if (el.classList.contains('sim-note')) {
    if (s.noteId !== id && !s.noteIds?.includes(id)) select({ noteId: id })
    menuTarget.value = { kind: 'note', id, at }
  }
  else { select({ zoneId: id }); menuTarget.value = { kind: 'zone', id, at } }
}
/** "Buradan kablo çek": the splice is made; a wire now starts from the connector's free port. */
function onBranch(nodeId: string, free: string, style: { awg: number; color: string }, at: Pt) {
  drawing.value = { from: [nodeId, free], corners: [], steps: [], cursor: at, client: menuClient, style }
}

/**
 * The wire exactly as a click would commit it. On a pin: the route the wire will get (hand corners, or the automatic
 * route). In free space: through the dropped corners to the snapped cursor, with the elbow a click would add.
 * `last` is where the next leg starts.
 */
const draw = computed(() => {
  const d = drawing.value
  const n = d && findNode(d.from[0])
  if (!d || !n) return null
  const s = wireEnd(n, d.from[1])
  const tn = d.target && findNode(d.target[0])
  // Virtual: the straight dashed line a virtual wire shows on hover, from the pin to the target or the pointer.
  if (drawingVirtual.value) return { pts: [s.p, d.target && tn ? wireEnd(tn, d.target[1]).p : d.cursor], last: s.p, pending: undefined }
  const stub = { x: s.p.x + s.dir.x * 16, y: s.p.y + s.dir.y * 16 }
  const last = d.corners.at(-1) ?? stub
  if (d.target && tn) {
    const t = wireEnd(tn, d.target[1])
    const auto = d.corners.length ? null : autoRoute(s, t, boxes.value.filter(b => b.id !== d.from[0] && b.id !== d.target![0]), [...routes.value.values()])
    return { pts: auto ?? route(s.p, s.dir, t.p, t.dir, d.corners), last, pending: undefined }
  }
  const c = { x: snapHalf(d.cursor.x), y: snapHalf(d.cursor.y) }
  const el = elbow(last, c)
  return { pts: route(s.p, s.dir, c, { x: 0, y: 0 }, [...d.corners, ...(el ? [el] : []), c], 0), last, pending: c }
})
const drawPath = computed(() => (draw.value ? toPath(draw.value.pts) : ''))
// Before a wire starts, the tag names the pin a click would start from (pins are too small to read when zoomed out).
const drawTag = computed<{ text: string; ok: boolean; x: number; y: number; transform?: string } | null>(() => {
  const d = drawing.value
  const r = root.value?.getBoundingClientRect()
  // Beside the pin's ring, on the side away from the part, so it never covers the pin or its labels.
  const beside = (ref: PortRef) => {
    const n = findNode(ref[0])
    if (!n) return undefined
    const { p, dir } = wireEnd(n, ref[1]), { x, y, zoom } = viewport.value
    const off = 9 * Math.max(1, zoom) + 6
    return {
      x: p.x * zoom + x + dir.x * off, y: p.y * zoom + y + dir.y * off,
      transform: `translate(${dir.x < 0 ? '-100%' : dir.x > 0 ? '0' : '-50%'}, ${dir.y < 0 ? '-100%' : dir.y > 0 ? '0' : '-50%'})`,
    }
  }
  const tagAt = (t: { text: string; ok: boolean }, c: Pt) => ({ text: t.text, ok: t.ok, x: c.x - (r?.left ?? 0) + 14, y: c.y - (r?.top ?? 0) + 14 })
  if (!d) {
    if (linkDrop.value) return tagAt(linkDrop.value, linkDrop.value.client)
    const h = hoverPin.value
    const name = h && portName(project.value, h, uiLang.value)
    const at = h && beside(h)
    return name && at ? { text: L(`${name} · tıkla: kablo başlat`, `${name} · click: start a wire`), ok: true, ...at } : null
  }
  if (d.wire && !d.target && !d.near) return tagAt(d.wire, d.client)
  const q = d.target ?? d.near
  const name = q && portName(project.value, q, uiLang.value)
  const at = q && beside(q)
  return q && name && at ? { text: d.target ? name : `${name} · ${refusal(d.from, q)}`, ok: !!d.target, ...at } : null
})

// The tag next to the wire that was clicked, in flow coordinates so it follows pan and zoom.
const wireTag = ref<{ id: string; x: number; y: number }>()
// A reshaped wire no longer runs where it was clicked: the tag goes rather than float off the wire.
watch(() => project.value.wires.find(w => w.id === wireTag.value?.id)?.waypoints, () => { wireTag.value = undefined })
const tagInfo = computed(() => (wireTag.value && selection.value.wireId === wireTag.value.id ? wireInfo(project.value, wireTag.value.id, true, uiLang.value) : undefined))
// A click where several wires run within the hit width opens a short list of them at the pointer; one wire: selected.
/** Wires whose drawn hit area lies under the point or within 3 screen px of it (closer than that cannot be aimed at). */
function wiresAt(x: number, y: number): string[] {
  const ids = new Set<string>()
  for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
    for (const el of document.elementsFromPoint(x + dx!, y + dy!)) {
      const id = el.closest('.vue-flow__edge')?.getAttribute('data-id')
      if (id && project.value.wires.some(w => w.id === id)) ids.add(id)
    }
  }
  return [...ids]
}
const chooser = ref<{ x: number; y: number; at: Pt; ids: string[]; peek?: string } | null>(null)
const chooserRows = computed(() => (chooser.value?.ids ?? []).flatMap((id) => {
  const i = wireInfo(project.value, id, false, uiLang.value)
  return i ? [{ id, ...i }] : []
}))
function onEdgeClick({ edge, event }: EdgeMouseEvent) {
  const at = 'clientX' in event ? flowAt(event) : undefined
  const ids = 'clientX' in event && !onTag(event) ? wiresAt(event.clientX, event.clientY) : []
  const r = root.value?.getBoundingClientRect()
  if (ids.length > 1 && at && r && 'clientX' in event) {
    // The press on the top wire selected it; nothing stays selected while the list is open, only the row under the pointer glows.
    selection.value = {}
    chooser.value = { x: event.clientX - r.left + 8, y: event.clientY - r.top + 8, at, ids: [edge.id, ...ids.filter(id => id !== edge.id)] }
    return
  }
  pickWire(edge.id, at)
}
function pickWire(id: string, at?: Pt) {
  chooser.value = null
  select({ wireId: id })
  if (at) wireTag.value = { id, ...at }
}

// Selected on drop, not on drag start: that would rebuild `nodes` mid-drag. With node-drag-threshold 0 the grab
// point is the pointerdown position, so the node follows from the first pixel (default 1 grabs at the first move).
/** Saves where the dragged parts are now; true when something had moved. */
function settle({ node, nodes: dragged }: Pick<NodeDragEvent, 'node' | 'nodes'>) {
  let moved = false
  // A part of a group: the whole selection moves as one (one undo step), the wires inside it keep their shape.
  if (groupIds.value.has(node.id)) {
    const n = project.value.nodes.find(p => p.id === node.id)
    const dx = n ? Math.round(node.position.x / CELL - n.x) : 0, dy = n ? Math.round(node.position.y / CELL - n.y) : 0
    if (dx || dy) { moveGroup(picked().nodes, picked().notes, dx, dy); moved = true }
    return moved
  }
  for (const d of dragged) {
    const x = Math.round(d.position.x / CELL), y = Math.round(d.position.y / CELL)
    const n = project.value.nodes.find(p => p.id === d.id)
    if (n && (n.x !== x || n.y !== y)) { moveNode(d.id, x, y); moved = true }
  }
  return moved
}
/** Shows these parts where the project has them, when a drag left them elsewhere without changing the project. */
function putBack(ids: string[]) {
  for (const id of ids) {
    const n = project.value.nodes.find(p => p.id === id), shown = findNode(id)
    if (n && shown) shown.position = { x: n.x * CELL, y: n.y * CELL }
  }
}
// Where a dragged navX2 will plug in when dropped now (canvas px).
const mount = ref<{ x: number; y: number; w: number; h: number }>()
// The boards on the MXP port of the roboRIO being dragged: they follow it.
let riders: ProjectNode[] = []
function followMxp(node: NodeDragEvent['node']) {
  const n = project.value.nodes.find(p => p.id === node.id)
  if (!n || groupIds.value.has(n.id)) return
  for (const r of riders) {
    const shown = findNode(r.id)
    if (shown) shown.position = { x: r.x * CELL + node.position.x - n.x * CELL, y: r.y * CELL + node.position.y - n.y * CELL }
  }
  if (!isMxpBoard(n)) return
  const at = landed(project.value, { ...n, x: node.position.x / CELL, y: node.position.y / CELL })
  const host = freeMxpHost(project.value, { ...n, x: node.position.x / CELL, y: node.position.y / CELL }, true)
  const b = nodeBox(at)
  mount.value = host && { x: b.x * CELL, y: b.y * CELL, w: b.w * CELL, h: b.h * CELL }
}
// The part drag under way. Its positions are saved on drop, or just before a key changes the project mid-drag.
let dragNode: NodeDragEvent | undefined
function onDragStart(e: NodeDragEvent) {
  dragNode = e
  riders = mxpBoards(project.value, e.node.id)
  gesture(true)
}
// The left button is down on the canvas: something may be following the pointer.
let held = false
// That press was called off: nothing more of it counts, the release and its click included.
let cancelled = false
let restoreRoutes: (() => void) | undefined
const release = () => {
  held = false
  if (cancelled) setTimeout(() => { cancelled = false })
}
/** Right-click or Esc mid-drag: everything goes back to where the drag started, with no undo step. */
function cancelDrag() {
  if (cancelled) return
  abortPress()
  drawing.value = null
  armCancel()
}
/** Calls off what the pointer is doing; a wire being drawn and an armed zone or note stay. */
function abortPress() {
  cancelled = true
  box.value = null
  anchor = undefined
  rubber.value = null
  if (drawing.value?.moving) drawing.value = null
  // Zone, note and wire-shape drags.
  window.dispatchEvent(new Event(CANCEL_DRAG))
  cancelGesture()
  // Ends Vue Flow's own part drag (and pin drag), which would otherwise keep following the held button.
  document.dispatchEvent(new MouseEvent('mouseup', { view: window, bubbles: true }))
  // After the watchers of the changes above have routed.
  if (restoreRoutes) setTimeout(restoreRoutes)
}
function onMouseDown(e: MouseEvent) {
  if (e.button !== 2 || !held) return
  e.preventDefault()
  e.stopPropagation()
  cancelDrag()
}
// Fingers. A second finger ends whatever the first one had begun and pinches the view; a finger held still opens the
// context menu; a part follows only after TOUCH_SLOP px, so a tap selects without nudging it.
const TOUCH_SLOP = 8, LONG_PRESS = 500
let finger: { x: number; y: number; node: boolean; moved: boolean } | undefined
let pressTimer: ReturnType<typeof setTimeout> | undefined
let pinch: { d: number; zoom: number; at: Pt } | undefined
// The fingers on the canvas as of the last touch start or end.
let touching: Touch[] = []
// The events made below to end Vue Flow's own gestures pass through these handlers untouched.
let faking = false
const fingers = (e: TouchEvent) => [...e.touches].filter(t => root.value!.contains(t.target as Element) && !(t.target as Element).closest('[data-overlay]'))
function endGestures(touches: Touch[]) {
  faking = true
  for (const t of touches) t.target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, changedTouches: [t] }))
  faking = false
}
const spread = ([a, b]: Touch[]) => ({ d: Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY), mid: { clientX: (a!.clientX + b!.clientX) / 2, clientY: (a!.clientY + b!.clientY) / 2 } })
function onTouchStart(e: TouchEvent) {
  if (faking) return
  const on = fingers(e)
  touching = on
  if (on.length < 2) {
    const t = on[0]
    if (!t || pinch) return
    finger = { x: t.clientX, y: t.clientY, node: !!(t.target as Element).closest('.vue-flow__node'), moved: false }
    clearTimeout(pressTimer)
    if (!drawing.value && !armed.value) pressTimer = setTimeout(() => longPress(t), LONG_PRESS)
    return
  }
  e.stopPropagation()
  e.preventDefault()
  clearTimeout(pressTimer)
  if (!pinch) {
    abortPress()
    endGestures(on.filter(t => ![...e.changedTouches].some(c => c.identifier === t.identifier)))
  }
  const { d, mid } = spread(on)
  pinch = { d, zoom: viewport.value.zoom, at: flowAt(mid) }
}
function onTouchMove(e: TouchEvent) {
  if (pinch) {
    e.stopPropagation()
    e.preventDefault()
    const on = fingers(e)
    if (on.length < 2) return
    const { d, mid } = spread(on)
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM.value, pinch.zoom * d / pinch.d))
    const r = root.value!.getBoundingClientRect()
    lastUserMove = Date.now()
    setViewport({ x: mid.clientX - r.left - pinch.at.x * zoom, y: mid.clientY - r.top - pinch.at.y * zoom, zoom })
    return
  }
  const t = e.changedTouches[0]!
  if (!finger || finger.moved) return
  if (Math.hypot(t.clientX - finger.x, t.clientY - finger.y) < TOUCH_SLOP) {
    if (finger.node) e.stopPropagation()
    return
  }
  finger.moved = true
  clearTimeout(pressTimer)
}
function onTouchEnd(e: TouchEvent) {
  if (faking) return
  clearTimeout(pressTimer)
  touching = fingers(e)
  if (!pinch) return
  e.stopPropagation()
  if (!touching.length) pinch = undefined
}
// A call or an app switch can take the page away with fingers down, and their release then never comes.
function onHidden() {
  if (!document.hidden || !touching.length) return
  clearTimeout(pressTimer)
  // What the finger was dragging goes back; a wire being drawn by taps stays.
  abortPress()
  endGestures(touching)
  touching = []
  pinch = undefined
  held = false
  cancelled = false
  resumeAnimations()
}
/** The same menu as a right-click at that point: the drag the press may have begun is called off first. */
function longPress(t: Touch) {
  if (!root.value) return
  abortPress()
  endGestures([t])
  held = false
  cancelled = false
  pressedPin = undefined
  // The release must not count as a tap.
  swallowClick = true
  t.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY, button: 2 }))
}
// No menu for the right-click that cancels, whenever the browser fires it.
function onMenuWhileHeld(e: MouseEvent) {
  if (!held && !cancelled) return
  e.preventDefault()
  e.stopPropagation()
}
/** R during a drag: the part is saved where it is under the pointer, then turned; drop and turn are one undo step. */
function rotateDragged() {
  const id = dragNode?.node.id
  if (id && groupIds.value.has(id)) return
  if (dragNode && id) {
    const node = findNode(id)
    if (!node) return
    settle({ node, nodes: [node] })
    select({ nodeId: id })
  }
  if (selection.value.nodeId) rotateNode(selection.value.nodeId)
}
function onDragStop(e: NodeDragEvent) {
  const { node } = e
  zoneDrag.value = null
  dragNode = undefined
  partDrag.value = false
  mount.value = undefined
  const boards = [...riders.map(r => r.id), ...e.nodes.filter(d => isMxpBoard(project.value.nodes.find(p => p.id === d.id))).map(d => d.id)]
  riders = []
  // Called off: the parts go back to their saved places.
  if (cancelled) {
    putBack([...e.nodes.map(d => d.id), ...boards])
    return
  }
  const moved = settle(e)
  // Dropped within its roboRIO, a board is back in the port: maybe no change to the project, so not redrawn by itself.
  putBack(boards)
  gesture(false)
  if (groupIds.value.has(node.id)) {
    if (!moved && !modPress) setTimeout(() => select({ nodeId: node.id }))
    return
  }
  // A press on a pin that did not move the part is the start of a wire, not a selection. Selecting mounts the inspector
  // (dozens of dropdowns for a PDH): done in the next task, so the dropped part and its wires paint first.
  if (!modPress && (moved || !pressedPin) && selection.value.nodeId !== node.id) setTimeout(() => select({ nodeId: node.id }))
}

/** Notes in a dragged group follow the part under the pointer. */
function onDrag(e: NodeDragEvent) {
  dragNode = e
  partDrag.value = true
  const { node } = e
  followMxp(node)
  const notes = selection.value.noteIds
  const n = notes?.length && groupIds.value.has(node.id) ? project.value.nodes.find(p => p.id === node.id) : undefined
  if (n) zoneDrag.value = { id: '', dx: Math.round(node.position.x / CELL - n.x), dy: Math.round(node.position.y / CELL - n.y), nodes: new Set(), notes: new Set(notes) }
}

function select(next: { nodeId?: string; wireId?: string; zoneId?: string; noteId?: string }) {
  chooser.value = null
  selection.value = next
  if (next.nodeId !== focused.value) focused.value = undefined
}

function onDrop(e: DragEvent) {
  const device = e.dataTransfer?.getData('application/x-sim-device')
  const def = device ? catalog[device] : undefined
  if (!def) return
  const p = screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
  addNode(def.id, Math.round(p.x / CELL - def.width / 2), Math.round(p.y / CELL - def.height / 2))
}

function onKey(e: KeyboardEvent) {
  if (menuOpen.value) return
  const t = e.target as HTMLElement | null
  if (t?.closest?.('input, textarea, select, [contenteditable="true"]')) return
  // Esc in a dialog or menu closes that and nothing here (they do not all mark the event as used).
  if (e.key === 'Escape' && t?.closest?.('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]:not([data-overlay])')) return
  // Mid-drag only R and Esc act: any other edit would work on positions not saved yet.
  if (held) {
    e.preventDefault()
    if (e.key === 'Escape') cancelDrag()
    else if (!cancelled && (e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) rotateDragged()
    return
  }
  if (chooser.value && e.key === 'Escape') {
    e.preventDefault()
    chooser.value = null
    return
  }
  if (pinChooser.value && e.key === 'Escape') {
    e.preventDefault()
    pinChooser.value = null
    return
  }
  if (armed.value && e.key === 'Escape') {
    e.preventDefault()
    armed.value = null
    return
  }
  if (drawing.value && (e.key === 'Escape' || e.key === 'Backspace')) {
    e.preventDefault()
    if (e.key === 'Escape' || !drawing.value.corners.length) drawing.value = null
    else undoCorner()
    return
  }
  const mod = e.ctrlKey || e.metaKey
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
  }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
  else if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); chooser.value = null; pick(project.value.nodes.map(n => n.id), []) }
  else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicate() }
  // Page text selected: the browser's own copy.
  else if (mod && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'x') && window.getSelection()?.isCollapsed !== false) {
    if (copySelection() && e.key.toLowerCase() === 'x') deleteSelection()
  }
  else if (mod && e.key.toLowerCase() === 'v') {
    // The paste event that follows brings the system clipboard (a copy from another tab); where none comes, the
    // in-memory copy is pasted.
    pastePending = true
    setTimeout(() => { if (pastePending) onPaste() })
  }
  else if (mod || e.altKey) return
  // Nothing else wanted this Esc (a drawing, a drag, a list or a popup): it ends the isolated view.
  else if (e.key === 'Escape' && isolation.value && !e.defaultPrevented && !keysOpen.value) exitIsolation()
  else if (e.key === 'Escape') select({})
  // Turkish keyboards give ı / İ on the same keys.
  else if ('iI\u0131\u0130'.includes(e.key)) { if (!guideOpen.value) toggleIsolation() }
  else if (e.key === 'r' || e.key === 'R') { if (selection.value.nodeId) rotateNode(selection.value.nodeId) }
  else if (e.key === 'f' || e.key === 'F') fitAll()
  else if (e.key === 'p' || e.key === 'P') togglePaired()
  else if (e.key === 'v' || e.key === 'V') virtualMode.value = !virtualMode.value
  else if (e.key === '+' || e.key === '=') zoomIn({ duration: 150 })
  else if (e.key === '-') zoomOut({ duration: 150 })
  else if (e.key === '?') keysOpen.value = !keysOpen.value
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    // Only when the canvas (or nothing) has focus: a focused button or switch must not delete the part.
    if (!canvasFocus()) return
    const s = selection.value
    if (s.nodeId || s.wireId || s.zoneId || s.noteId || s.nodeIds || s.noteIds) { e.preventDefault(); deleteSelection() }
  }
  // Guide open and nothing selected: left / right walk the guide item by item (with a selection they nudge it).
  else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && guideOpen.value && !Object.values(selection.value).some(v => v) && (canvasFocus() || plainButtonFocus())) {
    e.preventDefault()
    guideStep(e.key === 'ArrowRight' ? 1 : -1)
  }
  // A plain button keeps focus after a click (e.g. "Sol" in the inspector): arrows still nudge then.
  else if (ARROWS[e.key] && (canvasFocus() || plainButtonFocus()) && (picked().nodes.length || picked().notes.length)) {
    e.preventDefault()
    const [x, y] = ARROWS[e.key]!, k = e.shiftKey ? 4 : 1
    nudge(x * k, y * k)
  }
}
function togglePaired() {
  paired.value = !paired.value
  // The drawing banner shows the state; outside a drawing the key needs its own feedback.
  if (!drawing.value) toast(paired.value ? L('Çift kablo açık', 'Paired wires on') : L('Çift kablo kapalı', 'Paired wires off'))
}
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const canvasFocus = () => {
  const a = document.activeElement
  return !a || a === document.body || !!root.value?.contains(a)
}
const plainButtonFocus = () => document.activeElement?.tagName === 'BUTTON' && !document.activeElement.getAttribute('role')
let pastePending = false
// The paste event reads the system clipboard without a permission prompt.
function onPaste(e?: ClipboardEvent) {
  pastePending = false
  if (held) return
  if ((e?.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return
  if (paste(e?.clipboardData?.getData('text/plain'), pointer && { x: pointer.x / CELL, y: pointer.y / CELL })) e?.preventDefault()
}
// Shift held over the canvas: the cursor says a drag now draws a selection box.
const shiftHeld = ref(false)
const onShift = (e: KeyboardEvent) => { shiftHeld.value = e.shiftKey }
const offShift = () => { shiftHeld.value = false }
const LISTENERS = [['pointerup', release], ['pointercancel', release], ['blur', release], ['keydown', onKey], ['keydown', onShift], ['keyup', onShift], ['blur', offShift], ['paste', onPaste], ['pointerup', resumeAnimations], ['pointercancel', resumeAnimations], ['blur', resumeAnimations]] as const
// Capture: before the canvas, Vue Flow and the context menu see them.
const CAPTURED = [['mousedown', onMouseDown], ['contextmenu', onMenuWhileHeld]] as const
onMounted(() => {
  if (props.readonly) return
  for (const [k, f] of LISTENERS) window.addEventListener(k, f as EventListener)
  for (const [k, f] of CAPTURED) window.addEventListener(k, f, true)
  document.addEventListener('visibilitychange', onHidden)
})
onBeforeUnmount(() => {
  // Turning the phone swaps this canvas out mid-drag: the drag is called off with it.
  if (held) abortPress()
  gesture(false)
  document.removeEventListener('visibilitychange', onHidden)
  for (const [k, f] of LISTENERS) window.removeEventListener(k, f as EventListener)
  for (const [k, f] of CAPTURED) window.removeEventListener(k, f, true)
})

// Shift+drag on empty canvas: a selection box (flow px). Parts and notes it touches join the selection on release.
const box = ref<{ x: number; y: number; w: number; h: number } | null>(null)
function startBox(e: PointerEvent) {
  e.preventDefault()
  e.stopPropagation()
  const el = root.value!
  el.setPointerCapture(e.pointerId)
  const a = flowAt(e)
  box.value = { x: a.x, y: a.y, w: 0, h: 0 }
  const move = (ev: PointerEvent) => {
    if (!box.value) return
    const b = flowAt(ev)
    box.value = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
  }
  const end = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', end)
    el.removeEventListener('pointercancel', end)
    const r = box.value
    box.value = null
    swallowNextClick()
    if (!r || r.w < 4 || r.h < 4) return
    const hit = (b: { x: number; y: number; w: number; h: number }) =>
      b.x * CELL < r.x + r.w && (b.x + b.w) * CELL > r.x && b.y * CELL < r.y + r.h && (b.y + b.h) * CELL > r.y
    const cur = picked()
    pick([...cur.nodes, ...project.value.nodes.filter(n => hit(nodeBox(n))).map(n => n.id)], [...cur.notes, ...(project.value.notes ?? []).filter(hit).map(n => n.id)])
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', end)
  el.addEventListener('pointercancel', end)
}

function focusNode(id: string) {
  const n = findNode(id)
  if (!n) return
  select({ nodeId: id })
  focused.value = id
  setCenter(n.position.x + n.dimensions.width / 2, n.position.y + n.dimensions.height / 2, { zoom: 1, duration: 300 })
}

// Armed (menu or palette): the next drag on the canvas draws a zone or a note, snapped to the grid, minimum 2x2.
// A plain click drops the default size around the click. Esc or right-click cancels.
const SIZES = { zone: { w: 16, h: 10 }, note: { w: 10, h: 5 } }
// A click-placed note follows the zoom (see defaultNoteSize).
const sizeOf = (kind: 'zone' | 'note') => (kind === 'note' ? defaultNoteSize(viewport.value.zoom) : SIZES.zone)
const rubber = ref<{ x: number; y: number; w: number; h: number } | null>(null)
let anchor: { x: number; y: number } | undefined
const cellOf = (e: PointerEvent) => { const p = flowAt(e); return { x: Math.round(p.x / CELL), y: Math.round(p.y / CELL) } }
function armDown(e: PointerEvent) {
  if (e.button !== 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  anchor = cellOf(e)
}
function armMove(e: PointerEvent) {
  if (!anchor) return
  const c = cellOf(e)
  rubber.value = Math.abs(c.x - anchor.x) + Math.abs(c.y - anchor.y) < 1 ? null
    : { x: Math.min(c.x, anchor.x), y: Math.min(c.y, anchor.y), w: Math.max(2, Math.abs(c.x - anchor.x)), h: Math.max(2, Math.abs(c.y - anchor.y)) }
}
function armUp() {
  const a = armed.value, at = anchor
  anchor = undefined
  if (!a || !at) return
  const size = sizeOf(a.kind)
  const r = rubber.value ?? { x: at.x - size.w / 2, y: at.y - size.h / 2, w: size.w, h: size.h }
  rubber.value = null
  armed.value = null
  if (a.kind === 'zone') {
    addZone({ name: a.name, x: r.x, y: r.y, w: r.w, h: r.h, color: a.color })
    if (selection.value.zoneId) editing.value = { kind: 'zone', id: selection.value.zoneId }
  }
  else {
    addNote({ text: '', x: Math.round(r.x), y: Math.round(r.y), w: r.w, h: r.h })
    if (selection.value.noteId) editing.value = { kind: 'note', id: selection.value.noteId }
  }
}
function armCancel() {
  anchor = undefined
  rubber.value = null
  armed.value = null
}
watch(armed, (a) => { if (a) { drawing.value = null; pinChooser.value = null } else rubber.value = null })
watch(drawing, (d) => { if (!d) pinChooser.value = null })
// The overlay covers the canvas, so the wheel is handed on to the canvas underneath to keep zooming possible.
function armWheel(e: WheelEvent) {
  e.preventDefault()
  root.value?.querySelector('.vue-flow__pane')?.dispatchEvent(new WheelEvent('wheel', e))
}

function fitRects(r: { x: number; y: number; w: number; h: number }[], padding: number, maxZoom = 4) {
  const x = Math.min(...r.map(b => b.x)), y = Math.min(...r.map(b => b.y))
  const width = Math.max(...r.map(b => b.x + b.w)) - x, height = Math.max(...r.map(b => b.y + b.h)) - y
  const el = root.value
  // Room is added around a small target instead of zooming in past maxZoom.
  const grow = el ? { w: Math.max(0, el.clientWidth / maxZoom - width), h: Math.max(0, el.clientHeight / maxZoom - height) } : { w: 0, h: 0 }
  fitBounds({ x: x - grow.w / 2, y: y - grow.h / 2, width: width + grow.w, height: height + grow.h }, { padding, duration: 300 })
}
/** Fits parts, zones, notes and virtual-wire tags (anything reaching past the parts would otherwise be cut). */
function fitAll() {
  const r = [...boxes.value, ...[...tags.value.values()].flat().map(t => t.rect), ...[...(project.value.zones ?? []), ...(project.value.notes ?? [])].map(z => ({ x: z.x * CELL, y: z.y * CELL, w: z.w * CELL, h: z.h * CELL }))]
  if (!r.length) return fitView({ padding: 0.05, duration: 300 })
  // A phone fits far out, where zone name tabs stand taller than the zone's edge: more room around.
  fitRects(r, props.slim ? 0.1 : 0.05)
}
/** Zooms to the selected part, or to the two parts a selected wire joins. */
function zoomToSelection() {
  const { wireId } = selection.value
  const w = wireId ? project.value.wires.find(x => x.id === wireId) : undefined
  const ids = picked().nodes.length ? picked().nodes : w ? [w.from[0], w.to[0]] : []
  if (ids.length) fitView({ nodes: ids, padding: 0.3, maxZoom: 2, duration: 300 })
}
const keysOpen = ref(false)
// The colours a new wire gets by the kind of pin it starts on (shared/project.ts `defaults`); Ethernet has its own jacket.
// CAN H wears the colour of its bus (shared/canBus.ts): the row shows the colours of this project's buses, yellow before any.
const LEGEND = computed(() => {
  const found = [...new Set(busColors(project.value).map(b => b.color))]
  const h = found.length ? found : ['yellow']
  const name = h.length > 1 ? L('hat rengi', 'bus colour') : wireColorName(h[0]!, uiLang.value).toLocaleLowerCase(uiLang.value)
  return [
    { colors: [['red'], ['black']], text: L('12V (+ kırmızı / − siyah)', '12V (+ red / − black)') },
    { colors: [h, ['green']], text: L(`CAN (H ${name} / L yeşil)`, `CAN (H ${name} / L green)`) },
    { colors: [['ethernet']], text: L('Ethernet (turkuaz)', 'Ethernet (teal)') },
    { colors: [['white']], text: L('Sinyal, PWM, USB (beyaz)', 'Signal, PWM, USB (white)') },
  ]
})
const KEYS = computed<[string, string][]>(() => [
  [L('Uca tıkla', 'Click a pin'), L('Kablo başlat; boş yere tıkla: köşe; hedef uca tıkla: bitir', 'Start a wire; click empty canvas: corner; click the target pin: finish')],
  [L('Esc / sağ tık', 'Esc / right-click'), L('Çizimi ya da seçimi bırak; sürüklerken: vazgeç, her şey eski yerine döner', 'Drop the drawing or the selection; while dragging: cancel, everything goes back')],
  [L('Sağ tık', 'Right-click'), L('Parçada, kabloda, alanda, notta ya da boş yerde: menü (çizim sırasında iptal eder)', 'On a part, wire, zone, note or empty canvas: menu (cancels while drawing)')],
  [L('Kabloyu kabloya bırak', 'End a wire on a wire'), L('Çizerken tıkla, uçtan sürükleyip bırak ya da seçili kablonun ucunu taşı: WAGO ile ek yapılır', 'Click it while drawing, drag from a pin onto it, or drag the chosen wire’s end there: a WAGO splices it')],
  ['Backspace', L('Çizerken son köşeyi sil', 'Delete the last corner while drawing')],
  [L('Shift+tık', 'Shift+click'), L('Parçayı seçime ekle ya da çıkar (Ctrl+tık da olur)', 'Add or remove a part from the selection (Ctrl+click too)')],
  [L('Shift+sürükle', 'Shift+drag'), L('Boş yerde kutu çiz: içindeki parçaları seç', 'On empty canvas, box-select parts')],
  [L('Shift+alan adı', 'Shift+zone name'), L('Alandaki parçaları seçime ekle', 'Add the zone’s parts to the selection')],
  ['Ctrl+A', L('Tüm parçaları seç', 'Select all parts')],
  ['Delete', L('Seçili parçayı, kabloyu, alanı ya da notu sil', 'Delete the selected part, wire, zone or note')],
  ['R', L('Seçili parçayı döndür', 'Rotate the selected part')],
  [L('Oklar', 'Arrows'), L('Seçimi bir kare kaydır (Shift ile 4 kare)', 'Nudge the selection one square (4 with Shift)')],
  ['← / →', L('Rehber açık, seçim yokken: önceki / sonraki madde', 'Guide open, nothing selected: previous / next item')],
  ['Ctrl+C / Ctrl+X', L('Seçimi kopyala / kes (aradaki kablolarla)', 'Copy / cut the selection (with wires between)')],
  ['Ctrl+V', L('İmlecin olduğu yere yapıştır', 'Paste at the pointer')],
  ['Ctrl+D', L('Seçimi yanına çoğalt', 'Duplicate the selection beside it')],
  ['Ctrl+Z', L('Geri al', 'Undo')],
  ['Ctrl+Y / Ctrl+Shift+Z', L('Yinele', 'Redo')],
  [L('Boşlukta sürükle', 'Drag empty canvas'), L('Tuvali kaydır (Space basılıyken her yerde)', 'Pan (anywhere while holding Space)')],
  [L('Tekerlek', 'Wheel'), L('Yakınlaş / uzaklaş (+ ve − tuşları da)', 'Zoom in / out (+ and − keys too)')],
  ['F', L('Hepsini sığdır', 'Fit everything')],
  ['P', L('Çift kablo aç / kapat', 'Paired wires on / off')],
  ['V', L('Sanal kablo modu: açıkken çizdiğin kablolar sanal (köşe istenmez)', 'Virtual wire mode: the wires you draw are virtual (no corners)')],
  ['I', L('Seçili parçaları izole et: yalnız onlar ve kabloları parlak kalır (Shift+tık: ekle / çıkar, Esc: çık)', 'Isolate the selected parts: only they and their wires stay bright (Shift+click: add / remove, Esc: exit)')],
  [L('Kablo ucunu sürükle', 'Drag a wire’s end'), L('Seçili kablonun ucunu başka bir uca ya da kabloya taşı', 'Move the chosen wire’s end to another pin or onto a wire')],
  [L('Kabloda çift tık', 'Double-click a wire'), L('Köşe ekle; köşede çift tık: köşeyi sil', 'Add a corner; double-click a corner to remove it')],
  ['?', L('Bu listeyi aç / kapat', 'Show / hide this list')],
])

async function openExample(make: (lang: 'tr' | 'en') => Project) {
  newProject(() => make(uiLang.value))
  await nextTick()
  await settled()
  fitAll()
}

// After a new project lands, its parts need a frame or two to be measured before the fit can see them.
/** Splices a wire (and its pair) in the middle of its longest run; the inspector's "Ek yap" buttons. */
function spliceMid(id: string, pair = false) {
  const q = simplify(routeOf(id) ?? [])
  const len = (i: number) => Math.hypot(q[i + 1]!.x - q[i]!.x, q[i + 1]!.y - q[i]!.y)
  let k = 0
  for (let i = 1; i < q.length - 1; i++) if (len(i) > len(k)) k = i
  if (q.length > 1) splice(id, routeOf, { x: (q[k]!.x + q[k + 1]!.x) / 2, y: (q[k]!.y + q[k + 1]!.y) / 2 }, { pair })
}
defineExpose({ focusNode, routes, spliceMid, fitView: async () => { await nextTick(); await settled(); fitAll() } })
</script>

<template>
  <ElfContextMenu @update:open="menuOpen = $event">
    <ElfContextMenuTrigger as-child :disabled="readonly || !!drawing || !!armed">
      <div
        ref="root"
        :inert="readonly || undefined"
        class="relative size-full"
        :class="[shiftHeld && !drawing && '[&_.vue-flow__pane]:cursor-crosshair!', compact && 'sim-compact']"
        @dragover.prevent
        @drop.prevent="onDrop"
        @pointerdown.capture="onPointerDownCapture"
        @touchstart.capture="onTouchStart"
        @touchmove.capture="onTouchMove"
        @touchend.capture="onTouchEnd"
        @touchcancel.capture="onTouchEnd"
        @click.capture="onClickCapture"
        @contextmenu.capture="onContextMenuCapture"
        @pointermove="onPointerMove"
        @pointerleave="pointer = undefined"
      >
        <svg class="absolute size-0" aria-hidden="true">
          <clipPath id="sim-pin-holes" clipPathUnits="userSpaceOnUse"><path :d="pinHoles" clip-rule="evenodd" /></clipPath>
        </svg>
        <VueFlow
          id="sim"
          :nodes="nodes"
          :edges="edges"
          :node-types="{ device: markRaw(DeviceNode) }"
          :edge-types="{ wire: markRaw(WireEdge) }"
          :connection-mode="ConnectionMode.Loose"
          :is-valid-connection="isValidConnection"
          :connection-radius="12"
          :connect-on-click="false"
          snap-to-grid
          :node-drag-threshold="0"
          :pan-on-drag="!multi"
          :snap-grid="[CELL, CELL]"
          :delete-key-code="null"
          :selection-key-code="null"
          :multi-selection-key-code="null"
          :zoom-on-double-click="false"
          :min-zoom="MIN_ZOOM"
          :max-zoom="MAX_ZOOM"
          :default-viewport="{ x: 40, y: 40, zoom: 1 }"
          fit-view-on-init
          class="bg-card"
          @connect="onConnect"
          @connect-start="onConnectStart"
          @connect-end="onConnectEnd"
          @move="onMove"
          :elements-selectable="false"
          @node-drag-start="onDragStart"
          @node-drag="onDrag"
          @node-drag-stop="onDragStop"
          @node-click="({ node, event }) => !mod(event as MouseEvent) && select({ nodeId: node.id })"
          @edge-click="onEdgeClick"
          @pane-click="multi || select({})"
        >
          <template #zoom-pane>
            <ZoneLayer @drag="zoneDrag = $event" />
            <NoteLayer :zone-drag="zoneDrag" />
            <div
              v-for="chip in chips"
              :key="chip.node"
              data-export-skip
              class="sim-vchip pointer-events-none absolute w-max border bg-card px-1 text-[10px] leading-tight whitespace-nowrap text-foreground"
              :class="chip.flagged ? 'border-destructive' : chip.chosen ? 'border-primary' : 'border-border'"
              :style="{ left: `${chip.x}px`, top: `${chip.y}px`, transformOrigin: '50% 100%', transform: `translate(-50%, -100%) scale(${1 / viewport.zoom})`, zIndex: 2700, opacity: chip.dimmed }"
            >{{ chip.text }}</div>
            <div
              v-if="rubber"
              data-export-skip
              class="pointer-events-none absolute border-2 border-dashed"
              :style="{ left: `${rubber.x * CELL}px`, top: `${rubber.y * CELL}px`, width: `${rubber.w * CELL}px`, height: `${rubber.h * CELL}px`, zIndex: 3000, borderColor: armed?.kind === 'zone' ? `var(--color-zone-${armed.color})` : 'var(--elf-primary)', background: 'color-mix(in srgb, var(--elf-primary) 10%, transparent)' }"
            />
            <div
              v-if="mount"
              data-export-skip
              class="pointer-events-none absolute border-2 border-dashed border-primary"
              :style="{ left: `${mount.x}px`, top: `${mount.y}px`, width: `${mount.w}px`, height: `${mount.h}px`, zIndex: 3000 }"
            />
            <div
              v-if="box"
              data-export-skip
              class="pointer-events-none absolute border border-dashed border-primary"
              :style="{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, zIndex: 3000, background: 'color-mix(in srgb, var(--elf-primary) 8%, transparent)' }"
            />
            <svg v-if="drawing" data-export-skip class="pointer-events-none absolute top-0 left-0 size-px overflow-visible" style="z-index: 3000">
              <path :d="drawPath" fill="none" stroke="var(--elf-background)" stroke-width="5" stroke-linejoin="round" stroke-opacity="0.8" />
              <path :d="drawPath" fill="none" stroke="var(--elf-primary)" :stroke-width="drawingVirtual ? 1.5 : 2.5" :stroke-dasharray="drawingVirtual ? '6 4' : '6 3'" :vector-effect="drawingVirtual ? 'non-scaling-stroke' : undefined" stroke-linejoin="round" />
              <rect v-for="(c, i) in drawingVirtual ? [] : drawing.corners" :key="i" :x="c.x - 3" :y="c.y - 3" width="6" height="6" fill="var(--elf-primary)" />
              <rect v-if="drawing.wire && !drawing.target" :x="snapHalf(drawing.wire.at.x) - 6" :y="snapHalf(drawing.wire.at.y) - 6" width="12" height="12" fill="none" :stroke="drawing.wire.ok ? 'var(--elf-primary)' : 'var(--elf-muted-foreground)'" stroke-width="2" />
            <rect v-if="draw?.pending" :x="draw.pending.x - 4" :y="draw.pending.y - 4" width="8" height="8" fill="none" stroke="var(--elf-primary)" stroke-width="1.5" />
            </svg>
            <div
              v-if="tagInfo && wireTag"
              data-export-skip
              class="pointer-events-none absolute w-max max-w-72 border border-border bg-card p-1.5 text-xs text-foreground"
              :style="{ left: `${wireTag.x + 12 / viewport.zoom}px`, top: `${wireTag.y + 12 / viewport.zoom}px`, transform: `scale(${1 / viewport.zoom})`, transformOrigin: '0 0', zIndex: 3000 }"
            >
              <div class="font-semibold">{{ tagInfo.title }}</div>
              <div class="flex items-center gap-1.5">
                <span class="inline-block size-3 border-2 border-[var(--color-wire-casing)]" :style="{ background: `var(--color-wire-${tagInfo.colorId})` }" />{{ tagInfo.awg }} AWG · {{ tagInfo.colorName }}
              </div>
              <div class="text-muted-foreground">{{ tagInfo.from }} → {{ tagInfo.to }}</div>
              <div v-if="tagInfo.fuse" class="text-muted-foreground">{{ tagInfo.fuse }}</div>
            </div>
          </template>
          <!-- offset = dot radius puts both layers' dot centres on grid points, so every 5th dot lines up with the minor grid. -->
          <Background variant="dots" :gap="CELL" :size="1.5" :offset="0.75" color="var(--color-grid-dot)" />
          <Background id="major" variant="dots" :gap="CELL * 5" :size="2.5" :offset="1.25" color="var(--color-grid-dot-major)" />
          <MiniMap
            v-if="!readonly && !slim"
            pannable
            zoomable
            node-color="var(--elf-input)"
            node-stroke-color="var(--elf-border)"
            mask-color="color-mix(in srgb, var(--elf-background) 60%, transparent)"
            :width="160"
            :height="110"
            :node-border-radius="0"
          />
        </VueFlow>
        <!-- Wires under one click: pick the one meant; hovering a row lights it on the canvas. -->
        <div
          v-if="chooser"
          data-export-skip
          data-overlay
          role="listbox"
          :aria-label="L('Buradaki kablolar', 'Wires here')"
          class="absolute z-30 w-max max-w-[28rem] border border-border bg-background py-1 text-xs"
          :style="{ left: `${chooser.x}px`, top: `${chooser.y}px` }"
          @pointerdown.stop
          @click.stop
          @mouseleave="chooser.peek = undefined"
        >
          <div class="px-2 pb-1 text-muted-foreground">{{ touch ? L(`Burada ${chooserRows.length} kablo var · dışarı dokun: kapat`, `${chooserRows.length} wires here · tap outside to close`) : L(`Burada ${chooserRows.length} kablo var · Esc: kapat`, `${chooserRows.length} wires here · Esc: close`) }}</div>
          <button
            v-for="w in chooserRows"
            :key="w.id"
            type="button"
            role="option"
            class="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-accent"
            @mouseenter="chooser.peek = w.id"
            @click.stop="pickWire(w.id, chooser.at)"
          >
            <span class="inline-block size-3 shrink-0 border-2 border-[var(--color-wire-casing)]" :style="{ background: `var(--color-wire-${w.colorId})` }" />
            <span class="min-w-0 truncate">{{ w.from }} → {{ w.to }}</span>
            <span class="ml-auto shrink-0 font-mono text-muted-foreground">{{ w.awg }} AWG</span>
          </button>
        </div>
        <!-- Pins under one finger: pick the one meant. -->
        <div
          v-if="pinChooser"
          data-export-skip
          data-overlay
          role="listbox"
          :aria-label="L('Buradaki uçlar', 'Pins here')"
          class="absolute z-30 max-h-[calc(100%-0.5rem)] w-max max-w-[min(20rem,100%)] overflow-y-auto border border-border bg-background text-xs"
          :style="{ left: `min(${pinChooser.x}px, 100% - 15rem)`, top: `max(4px, min(${pinChooser.y}px, 100% - ${pinChooser.refs.length * 2.75}rem - 4px))` }"
        >
          <button
            v-for="p in pinChooser.refs"
            :key="p.join()"
            type="button"
            role="option"
            class="flex min-h-11 w-full min-w-40 items-center px-3 text-left hover:bg-accent"
            @click="pinChooser.pick(p)"
          >{{ portName(project, p, uiLang) }}</button>
        </div>
        <!-- What the default wire colours mean. -->
        <ul v-if="!readonly && !slim" data-export-skip data-overlay class="pointer-events-none absolute top-2 left-2 z-10 flex flex-wrap gap-x-4 gap-y-1 border border-border bg-background/90 px-2 py-1 text-xs text-muted-foreground">
          <li v-for="g in LEGEND" :key="g.text" class="flex items-center gap-1.5">
            <span class="flex flex-col gap-px"><i v-for="(row, i) in g.colors" :key="i" class="flex h-[3px] w-6 outline outline-1 outline-border"><b v-for="c in row" :key="c" class="flex-1" :style="{ background: `var(--color-wire-${c})` }" /></i></span>
            {{ g.text }}
          </li>
        </ul>
        <!-- View controls: zoom, fit, zoom to the selection and the shortcut list. -->
        <div v-if="!readonly" data-export-skip data-overlay class="absolute bottom-2 left-2 z-10 flex items-center border border-border bg-background text-xs" :class="slim && '[&>button]:h-11 [&>button]:min-w-11'">
          <button type="button" class="px-2 py-1 hover:bg-accent" :title="L('Uzaklaş (−)', 'Zoom out (−)')" :aria-label="L('Uzaklaş', 'Zoom out')" @click="zoomOut({ duration: 150 })">−</button>
          <span class="w-11 text-center font-mono tabular-nums" aria-live="polite" :aria-label="L('Yakınlık', 'Zoom level')">{{ Math.round(viewport.zoom * 100) }}%</span>
          <button type="button" class="px-2 py-1 hover:bg-accent" :title="L('Yakınlaş (+)', 'Zoom in (+)')" :aria-label="L('Yakınlaş', 'Zoom in')" @click="zoomIn({ duration: 150 })">+</button>
          <button type="button" class="border-l border-border px-2 py-1 hover:bg-accent" :title="L('Hepsini sığdır (F)', 'Fit everything (F)')" @click="fitAll">{{ L('Sığdır', 'Fit') }}</button>
          <button
            v-if="!slim"
            type="button"
            class="border-l border-border px-2 py-1 hover:bg-accent disabled:opacity-40"
            :title="L('Seçili öğeye yakınlaş', 'Zoom to the selection')"
            :disabled="!selection.nodeId && !selection.wireId && !selection.nodeIds?.length"
            @click="zoomToSelection"
          >{{ L('Seçime git', 'Go to selection') }}</button>
          <ElfPopover v-if="!slim && !touch" v-model:open="keysOpen">
            <ElfPopoverTrigger as-child>
              <button type="button" class="border-l border-border px-2 py-1 hover:bg-accent" :title="L('Kısayollar (?)', 'Shortcuts (?)')">{{ L('Kısayollar', 'Shortcuts') }}</button>
            </ElfPopoverTrigger>
            <ElfPopoverContent side="top" align="start" class="w-96 p-3 text-xs">
              <div class="mb-2 font-semibold">{{ L('Kısayollar', 'Shortcuts') }}</div>
              <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <template v-for="[k, v] in KEYS" :key="k">
                  <dt class="font-mono whitespace-nowrap">{{ k }}</dt>
                  <dd class="text-muted-foreground">{{ v }}</dd>
                </template>
              </dl>
            </ElfPopoverContent>
          </ElfPopover>
        </div>
        <!-- The modes that are on (or can be turned on), stacked above the view controls. -->
        <div v-if="!readonly" data-export-skip data-overlay class="absolute left-2 z-10 flex flex-col items-start gap-1 text-xs" :class="slim ? 'bottom-15 [&>button]:min-h-11' : 'bottom-11'">
          <button
            v-if="isolation"
            type="button"
            class="border border-primary bg-background px-2 py-1 hover:bg-accent"
            @click="exitIsolation"
          >{{ L(`İzole: ${isolation.size} parça — Kapat`, `Isolated: ${isolation.size} ${isolation.size === 1 ? 'part' : 'parts'} — Exit`) }}{{ touch ? '' : ' (Esc)' }}</button>
          <button
            type="button"
            class="border px-2 py-1"
            :class="virtualMode ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-border bg-background hover:bg-accent'"
            :aria-pressed="virtualMode"
            :title="L('Açıkken çizdiğin kablolar sanal olur (V)', 'While on, the wires you draw are virtual (V)')"
            @click="virtualMode = !virtualMode"
          >{{ virtualMode ? L('Sanal kablo: açık', 'Virtual wire: on') : L('Sanal kablo', 'Virtual wire') }}{{ touch ? '' : ' (V)' }}</button>
        </div>
        <!-- Empty canvas: how to start. Outside the flow pane, so exports never see it. -->
        <div v-if="!readonly && !project.nodes.length && !armed" class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" :class="slim ? 'justify-end! p-2' : 'p-6'">
          <div data-overlay class="pointer-events-auto max-h-full w-full max-w-sm overflow-y-auto border border-border bg-background/95 p-4 text-sm text-foreground">
            <h2 class="mb-2 font-semibold">{{ L('Tuval boş', 'The canvas is empty') }}</h2>
            <ol v-if="slim" class="mb-3 flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
              <li>{{ L('Soldaki "Parça" düğmesine dokun, sonra bir parça seç.', 'Tap “Parts” on the left, then pick a part.') }}</li>
              <li>{{ L('Kablo için bir uca dokun, sonra hedef uca dokun.', 'For a wire, tap a pin, then tap the target pin.') }}</li>
              <li>{{ L('Bitince üstteki "Doğrula" ile devreyi denetle.', 'When done, press “Check” above to verify the circuit.') }}</li>
            </ol>
            <ol v-else-if="touch" class="mb-3 flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
              <li>{{ L('Soldaki listeden bir parçaya dokun.', 'Tap a part in the list on the left.') }}</li>
              <li>{{ L('Kablo için bir uca dokun, köşe istediğin yerlere dokun, sonra hedef uca dokun.', 'For a wire, tap a pin, tap where you want corners, then tap the target pin.') }}</li>
              <li>{{ L('Menü için parçaya ya da boş yere basılı tut.', 'Press and hold a part or empty canvas for the menu.') }}</li>
              <li>{{ L('Bitince üstteki "Doğrula" ile devreyi denetle.', 'When done, press “Check” above to verify the circuit.') }}</li>
            </ol>
            <ol v-else class="mb-3 flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
              <li>{{ L('Soldaki listeden bir parçaya tıkla ya da onu tuvale sürükle.', 'Click a part in the list on the left, or drag it onto the canvas.') }}</li>
              <li>{{ L('Kablo için bir uca tıkla, köşe istediğin yerlere tıkla, sonra hedef uca tıkla.', 'For a wire, click a pin, click where you want corners, then click the target pin.') }}</li>
              <li>{{ L('Birden çok parça için Shift ile tıkla ya da boş yerde Shift ile sürükle; Ctrl+C / Ctrl+V ile kopyala.', 'For several parts Shift+click or Shift+drag on empty canvas; copy with Ctrl+C / Ctrl+V.') }}</li>
              <li>{{ L('Bitince üstteki "Doğrula" ile devreyi denetle.', 'When done, press “Check” above to verify the circuit.') }}</li>
            </ol>
            <div class="mb-1 text-xs text-muted-foreground">{{ L('Ya da hazır bir örnekle başla:', 'Or start from an example:') }}</div>
            <div class="grid gap-2" :class="slim && 'grid-cols-2'">
              <ElfButton v-for="e in EXAMPLES" :key="e.file.en" variant="outline" class="h-auto flex-col items-start gap-0 py-1.5 text-left whitespace-normal" @click="openExample(e.make)">
                <span>{{ e.name[uiLang] }}</span>
                <span class="text-xs font-normal text-muted-foreground">{{ e.about[uiLang] }}</span>
              </ElfButton>
            </div>
          </div>
        </div>
        <div
          v-if="drawTag"
          class="pointer-events-none absolute z-20 border bg-background px-1.5 py-0.5 text-xs whitespace-nowrap"
          :class="drawTag.ok ? 'border-primary text-foreground' : 'border-border text-muted-foreground'"
          :style="{ left: `${drawTag.x}px`, top: `${drawTag.y}px`, transform: drawTag.transform }"
        >{{ drawTag.text }}</div>
        <div
          v-if="armed"
          class="absolute inset-0 z-10 cursor-crosshair touch-none"
          aria-hidden="true"
          @pointerdown.prevent="armDown"
          @pointermove="armMove"
          @pointerup="armUp"
          @pointercancel="armCancel"
          @contextmenu.prevent.stop="armCancel"
          @wheel="armWheel"
        />
        <div v-if="armed" data-overlay class="pointer-events-none absolute top-2 left-1/2 z-20 flex w-max max-w-[96%] -translate-x-1/2 items-center gap-2 border border-primary bg-background px-2 py-1 text-xs text-foreground">
          {{ armed.kind === 'zone' ? L('Alanı çizmek için tuvalde sürükle', 'Drag on the canvas to draw the zone') : L('Notu çizmek için tuvalde sürükle', 'Drag on the canvas to draw the note') }}{{ touch ? '' : L(' · Esc: vazgeç', ' · Esc: cancel') }}
          <button v-if="touch" type="button" class="pointer-events-auto min-h-11 border border-border px-3 hover:bg-accent" @click="armCancel">{{ L('İptal', 'Cancel') }}</button>
        </div>
        <div v-if="drawing" class="pointer-events-none absolute left-1/2 w-max -translate-x-1/2 border border-border bg-background/90 text-xs text-foreground" :class="[tight ? 'top-1' : 'top-2 px-2 py-1', touch ? 'max-w-[98%] text-center' : 'max-w-[90%]']">
          <template v-if="tight" />
          <template v-else-if="touch">{{ drawing.moving ? L('Bir uca ya da kabloya bırak', 'Drop on a pin or a wire') : drawingVirtual ? L('Hedef uca dokun', 'Tap the target pin') : L('Köşe için boş yere, bitirmek için uca dokun', 'Tap empty canvas for a corner, a pin to finish') }}</template>
          <template v-else>{{ drawing.moving ? L('Bir uca ya da ek yapmak için bir kabloya bırak · Esc ya da sağ tık iptal', 'Drop on a pin, or on a wire to splice · Esc or right-click cancels') : drawingVirtual ? L('Sanal kablo: hedef uca (ya da ek yapmak için bir kabloya) tıkla · Esc ya da sağ tık iptal', 'Virtual wire: click the target pin (or a wire to splice) · Esc or right-click cancels') : L('Köşe için boş alana, bitirmek için bir uca (ya da ek yapmak için bir kabloya) tıkla · Esc ya da sağ tık iptal · Backspace son köşeyi siler', 'Click empty canvas for a corner, a pin to finish (or a wire to splice) · Esc or right-click cancels · Backspace removes the last corner') }}</template>
          <!-- Buttons, not only text: the wiring options, and on touch what Esc and Backspace do. -->
          <div v-if="!drawing.moving" data-overlay class="flex justify-center gap-1" :class="[touch && '[&>button]:min-h-11', tight ? 'whitespace-nowrap' : 'mt-1 flex-wrap']">
            <button type="button" class="pointer-events-auto border border-border px-2 py-0.5 hover:bg-accent" :aria-pressed="paired" @pointerdown.stop @click.stop="togglePaired">
              <template v-if="touch">{{ paired ? L('Çift: açık', 'Paired: on') : L('Çift: kapalı', 'Paired: off') }}</template>
              <template v-else>{{ paired ? L('Çift kablo: açık — P ile kapat', 'Paired wires: on — press P to turn off') : L('Çift kablo: kapalı — P ile aç', 'Paired wires: off — press P to turn on') }}</template>
            </button>
            <button type="button" class="pointer-events-auto border px-2 py-0.5" :class="virtualMode ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-accent'" :aria-pressed="virtualMode" @pointerdown.stop @click.stop="virtualMode = !virtualMode">
              <template v-if="touch">{{ virtualMode ? L('Sanal: açık', 'Virtual: on') : L('Sanal: kapalı', 'Virtual: off') }}</template>
              <template v-else>{{ virtualMode ? L('Sanal kablo: açık — V ile kapat', 'Virtual wire: on — press V to turn off') : L('Sanal kablo: kapalı — V ile aç', 'Virtual wire: off — press V to turn on') }}</template>
            </button>
            <template v-if="touch">
              <button type="button" class="pointer-events-auto border border-border px-2 hover:bg-accent disabled:opacity-40" :disabled="!drawing.corners.length" @click="undoCorner">{{ L('Köşeyi geri al', 'Undo corner') }}</button>
              <button type="button" class="pointer-events-auto border border-border px-3 hover:bg-accent" @click="drawing = null">{{ L('İptal', 'Cancel') }}</button>
            </template>
          </div>
          <button v-else-if="touch" data-overlay type="button" class="pointer-events-auto min-h-11 border border-border px-3 hover:bg-accent" :class="!tight && 'mt-1'" @click="drawing = null">{{ L('İptal', 'Cancel') }}</button>
        </div>
        <SelectionBar v-if="!readonly && touch && !drawing && !armed && !pinChooser" :slim="slim" />
      </div>
    </ElfContextMenuTrigger>
    <SimMenu :target="menuTarget" @branch="onBranch" @fit="fitAll" />
  </ElfContextMenu>
</template>
