import { toast } from '@xouyi/elfui'

let started = false

/** Keeps the app on the device (modules/offline) and says when that is done, or when a newer version is waiting. */
export function useOffline() {
  onMounted(() => {
    // The worker exists only in a build; plain http has no service workers at all.
    if (started || import.meta.dev || !('serviceWorker' in navigator)) return
    started = true
    void start(navigator.serviceWorker).catch(() => { /* blocked, or no connection: the app works as before */ })
  })
}

async function start(sw: ServiceWorkerContainer) {
  // Another tab took the update: the old version's files are gone, so this one follows. Edits are saved on pagehide.
  sw.addEventListener('controllerchange', () => location.reload())
  const reg = await sw.register('/sw.js')
  const offer = (worker: ServiceWorker) => toast(L('Yeni sürüm hazır', 'A new version is ready'), {
    id: 'offline-update',
    description: L('Projen kayıtlı kalır.', 'Your project stays saved.'),
    duration: 0,
    action: {
      label: L('Yenile', 'Reload'),
      onClick: () => {
        // A page opened with a hard reload has no controller to change, so watch the worker as well.
        worker.addEventListener('statechange', () => { if (worker.state === 'activated') location.reload() })
        worker.postMessage('update')
      },
    },
  })
  const watchWorker = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', () => {
    if (worker.state !== 'installed') return
    if (reg.active) offer(worker)
    else toast.success(L('İnternetsiz kullanıma hazır', 'Ready to use offline'), { id: 'offline-ready', description: L('ElectroWare bu cihazda artık bağlantı olmadan da açılır.', 'ElectroWare now opens on this device without a connection.') })
  })
  if (reg.waiting && reg.active) offer(reg.waiting)
  watchWorker(reg.installing)
  reg.addEventListener('updatefound', () => watchWorker(reg.installing))
  // An app kept open on a phone comes back without loading a page: look for a new version then.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => { /* offline */ }) })
}
