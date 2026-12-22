// A whole project as text for the URL hash (#p=…): JSON -> deflate-raw -> base64url. Without CompressionStream the JSON
// is encoded as is, marked with a leading "." (not a base64url character). The text comes from a stranger's link, so it
// is size-limited and goes through the same parser as an opened file.
import { parseProject } from './project'
import type { Project } from './project'

export const SHARE_PARAM = '#p='
/** Longer links get cut by some chat apps; the app suggests sending the file instead. */
export const SHARE_WARN = 8000
// A big robot is ~40 kB of JSON and ~5 kB as a link; these only stop hostile input from freezing the tab.
const DATA_MAX = 200_000
const JSON_MAX = 1_000_000
const COUNT_MAX = 1000
const COORD_MAX = 5000

const BROKEN = 'Bağlantı bozuk ya da eksik: proje açılamadı.'
const TOO_BIG = 'Bağlantıdaki proje çok büyük.'

export const shareData = (hash: string): string | undefined => (hash.startsWith(SHARE_PARAM) ? hash.slice(SHARE_PARAM.length) : undefined)

function toBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))

/** Runs bytes through a (de)compression stream, giving up past `max` output bytes. */
async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream, max: number): Promise<Uint8Array> {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    size += r.value.length
    if (size > max) { await reader.cancel(); throw new RangeError(TOO_BIG) }
    chunks.push(r.value as Uint8Array<ArrayBuffer>)
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}

export async function encodeShare(p: Project, compress = typeof CompressionStream === 'function'): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(p))
  return compress ? toBase64Url(await pipe(json, new CompressionStream('deflate-raw'), Infinity)) : `.${toBase64Url(json)}`
}

function checkSize(p: Project) {
  const lists = [p.nodes, p.wires, p.zones ?? [], p.notes ?? [], ...p.wires.map(w => w.waypoints)]
  const coords = [...p.nodes.flatMap(n => [n.x, n.y]), ...p.wires.flatMap(w => w.waypoints.flat()),
    ...[...p.zones ?? [], ...p.notes ?? []].flatMap(r => [r.x, r.y, r.w, r.h])]
  if (lists.some(l => l.length > COUNT_MAX) || coords.some(c => Math.abs(c) > COORD_MAX)) throw new RangeError(TOO_BIG)
}

/** The project in a link; throws an Error with a message for the user. */
export async function decodeShare(data: string): Promise<Project> {
  if (data.length > DATA_MAX) throw new Error(TOO_BIG)
  let input: unknown
  try {
    const plain = data.startsWith('.')
    let bytes: Uint8Array = fromBase64Url(plain ? data.slice(1) : data)
    if (!plain) bytes = await pipe(bytes as Uint8Array<ArrayBuffer>, new DecompressionStream('deflate-raw'), JSON_MAX)
    if (bytes.length > JSON_MAX) throw new RangeError(TOO_BIG)
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch (e) {
    throw new Error(e instanceof RangeError ? TOO_BIG : BROKEN)
  }
  const p = parseProject(input)
  checkSize(p)
  return p
}
