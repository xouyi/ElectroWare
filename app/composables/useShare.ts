import { toast } from '@xouyi/elfui'
import { SHARE_PARAM, SHARE_WARN, decodeShare, encodeShare, shareData } from '../../shared/share'
import type { Project } from '../../shared/project'
import { isBlank } from '../../shared/recent'

/** Sharing a project as a link: "Paylaş" copies it, opening one loads it (asking first when other work would go). */
export function useShare(opened: () => void) {
  const { project, newProject, keepCurrent } = useProject()
  /** A linked project waiting for the answer to "replace yours?". */
  const incoming = ref<Project>()
  /** Whether the own project stays in the recent list when the linked one opens. */
  const kept = ref(true)
  const { touch } = useDevice()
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
    const same = JSON.stringify(project.value) === JSON.stringify(p)
    if (!isBlank(project.value) && !same) { kept.value = keepCurrent(); incoming.value = p; return }
    clearHash()
    // The open project already is the linked one: no second slot for it.
    if (same) return opened()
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
    // A phone or tablet hands the link to its own share sheet; closing the sheet is not a failure.
    if (touch.value && typeof navigator.share === 'function') {
      try { await navigator.share({ title: project.value.name, url: link }); return }
      catch (e) { if ((e as Error).name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(link) } catch { manualLink.value = link; return }
    if (link.length > SHARE_WARN) toast(L(`Bağlantı kopyalandı ama çok uzun (${link.length} karakter): bazı uygulamalar keser. "Dosya → Proje (JSON)" ile dosyayı göndermek daha güvenli.`, `Link copied, but it is very long (${link.length} characters): some apps cut it off. Sending the file with “File → Project (JSON)” is safer.`), { duration: 10_000 })
    else toast(L(`Bağlantı kopyalandı (${link.length} karakter).`, `Link copied (${link.length} characters).`))
  }

  onMounted(() => { void openLink(); window.addEventListener('hashchange', openLink) })
  onUnmounted(() => window.removeEventListener('hashchange', openLink))

  return { incoming, kept, manualLink, answer, dismiss, copyLink }
}
