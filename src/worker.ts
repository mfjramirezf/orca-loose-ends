import type { OrcaWorkerApi } from 'orca/worker'
import { clip, savedLocale, saveLocale } from './data'
import { messagesFor } from './messages'
import { fill } from './panel/locale.ts'
import type { Stale, StaleList } from './protocol'
import { idleDays, readDismissed, staleSpaces, writeDismissed } from './stale'

let staleWatcher: ReturnType<typeof setInterval> | undefined

/** Cada cuánto se revisan los temas botados; se mide en días, así que basta con pocas veces. */
export const STALE_POLL_MS = 10 * 60_000

/** Corre las tareas de a una, en el orden en que llegan. */
function inOrder() {
  let queue: Promise<unknown> = Promise.resolve()
  return <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task)
    queue = result.catch(() => undefined) // el error le llega a quien encoló, no al siguiente
    return result
  }
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  let locale = savedLocale()
  let say = messagesFor(locale)
  // Las lecturas pasan de a una: una respuesta vieja no revive un tema recién descartado.
  const enqueue = inOrder()

  orca.panels.handle('space.open', ({ id }) => orca.host.call('workspace.open', { workspaceId: id }))

  // Temas botados: se revisan siempre, aunque el panel no se abra, porque el aviso va en la barra.
  let stale: Stale[] = []
  let incomplete = false
  let postedStale = ''
  const showStale = async (spaces: Stale[], partial: boolean): Promise<StaleList> => {
    stale = spaces
    incomplete = partial
    const list = { spaces, partial }
    const signature = JSON.stringify(list)
    if (signature !== postedStale) orca.panels.post('stale.changed', list)
    postedStale = signature
    await orca.host.call('statusBar.update', { id: 'loose-ends', ...staleLook(spaces, Date.now(), locale, partial) })
    return list
  }
  const refreshStale = async (): Promise<StaleList> => {
    try {
      const { workspaces, truncated, statusTruncated } = await orca.host.call('workspace.list', { includeStatus: true })
      const spaces = staleSpaces(workspaces, Date.now(), readDismissed(orca.log))
      return await showStale(spaces, truncated || statusTruncated === true)
    } catch (error) {
      postedStale = '' // el panel muestra el error: la próxima lista buena se avisa aunque sea igual
      throw error
    }
  }
  const logStaleFailure = (error: unknown) => orca.log(`Could not check the loose ends: ${String(error)}`)
  orca.panels.handle('stale.list', async (input) => {
    if (input.locale !== locale) {
      locale = input.locale
      say = messagesFor(locale)
      try {
        saveLocale(locale)
      } catch (error) {
        orca.log(`Could not remember the language: ${String(error)}`) // rige igual hasta reiniciar
      }
    }
    return enqueue(refreshStale)
  })
  orca.panels.handle('stale.dismiss', ({ id }) =>
    enqueue(async () => {
      const target = stale.find((space) => space.id === id)
      if (target) writeDismissed({ ...readDismissed(orca.log), [id]: target.idleSince })
      return refreshStale()
    })
  )
  // El botón de la barra lleva al tema más olvidado.
  orca.commands.register('open-oldest', async () => {
    const oldest = stale[0]
    if (!oldest) return incomplete ? say.partial : say.emptyTitle
    await orca.host.call('workspace.open', { workspaceId: oldest.id })
    return fill(say.opened, { name: oldest.name })
  })
  clearInterval(staleWatcher) // de una activación anterior sin `deactivate`
  staleWatcher = setInterval(() => enqueue(refreshStale).catch(logStaleFailure), STALE_POLL_MS)
  staleWatcher.unref()

  await enqueue(refreshStale).catch(logStaleFailure)
}

/**
 * El botón de temas botados: oculto si no hay ninguno; rojo si alguno pasó los cinco días. `partial`: Orca
 * recortó la lista, así que puede haber más.
 */
export function staleLook(spaces: readonly Stale[], now: number, locale: string, partial = false) {
  const say = messagesFor(locale)
  if (spaces.length === 0) return { visible: false }
  const urgent = spaces.some(({ tone }) => tone === 'danger')
  const lines = spaces.slice(0, 5).map(({ name, idleSince }) => `${clip(name, 26)}: ${idleDays(idleSince, now, locale)}`)
  if (spaces.length > 5) lines.push(fill(say.more, { count: String(spaces.length - 5) }))
  return {
    visible: true,
    text: spaces.length === 1 && !partial ? say.one : fill(say.many, { count: `${spaces.length}${partial ? '+' : ''}` }),
    icon: urgent ? ('error' as const) : ('warning' as const),
    tone: urgent ? ('danger' as const) : ('warning' as const),
    tooltip: clip(`${say.idle}\n${lines.join('\n')}\n${say.openOldest}`)
  }
}

export function deactivate(): void {
  clearInterval(staleWatcher)
  staleWatcher = undefined
}
