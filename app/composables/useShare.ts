import { toast } from '@xouyi/elfui'
import { SHARE_PARAM, SHARE_WARN, decodeShare, encodeShare, shareData } from '../../shared/share'
import type { Project } from '../../shared/project'

const isBlank = (p: Project) => !p.nodes.length && !p.zones?.length && !p.notes?.length

/** Sharing a project as a link: "Paylaş" copies it, opening one loads it (asking first when other work would go). */
export function useShare(opened: () => void) {
  const { project, newProject } = useProject()
  /** A linked project waiting for the answer to "replace yours?". */
  const incoming = ref<Project>()
  /** The link, shown for copying by hand when the clipboard refuses. */
  const manualLink = ref('')

  const clearHash = () => history.replaceState(history.state, '', location.pathname + location.search)
  async function load(p: Project) {
    newProject(() => p)
    await nextTick()
    opened()
  }

  async function openLink() {
    const data = shareData(location.hash)
    if (data === undefined) return
    let p: Project
    try { p = await decodeShare(data, uiLang.value) } catch (e) {
      clearHash()
      toast((e as Error).message, { variant: 'destructive' })
      return
    }
    if (!isBlank(project.value) && JSON.stringify(project.value) !== JSON.stringify(p)) { incoming.value = p; return }
    clearHash()
    await load(p)
  }
  /** Answers the question; closing the dialog any other way keeps the own project. */
  function answer(open: boolean) {
    const p = incoming.value
    if (!p) return
    incoming.value = undefined
    clearHash()
    if (open) void load(p)
  }

  // The dialog's action button also closes it, and the close comes first: let the click's own answer(true) win.
  const dismiss = () => { setTimeout(() => answer(false)) }

  async function copyLink() {
    const link = `${location.origin}${location.pathname}${SHARE_PARAM}${await encodeShare(project.value)}`
    try { await navigator.clipboard.writeText(link) } catch { manualLink.value = link; return }
    if (link.length > SHARE_WARN) toast(L(`Bağlantı kopyalandı ama çok uzun (${link.length} karakter): bazı uygulamalar keser. "Dışa Aktar → Proje (JSON)" ile dosyayı göndermek daha güvenli.`, `Link copied, but it is very long (${link.length} characters): some apps cut it off. Sending the file with “Export → Project (JSON)” is safer.`), { duration: 10_000 })
    else toast(L(`Bağlantı kopyalandı (${link.length} karakter).`, `Link copied (${link.length} characters).`))
  }

  onMounted(() => { void openLink(); window.addEventListener('hashchange', openLink) })
  onUnmounted(() => window.removeEventListener('hashchange', openLink))

  return { incoming, manualLink, answer, dismiss, copyLink }
}
