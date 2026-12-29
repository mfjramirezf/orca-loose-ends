import { randomUUID } from 'node:crypto'
import type { OrcaWorkerApi } from 'orca/worker'
import { connect, shownFolder, updateConnection } from './claude'
import { messagesFor } from './messages'
import { fill } from './panel/locale.ts'
import type { Stale } from './protocol'
import { idleDays, readDismissed, staleSpaces, writeDismissed } from './stale'
import {
  clip,
  describe,
  hint,
  label,
  look,
  nextLevel,
  savedLocale,
  saveLocale,
  stateOwner,
  toState,
  writeState,
  type RecapState
} from './state'

let current: RecapState = { enabled: false, level: 'normal' }
let closed = false
let instance = ''
let staleWatcher: ReturnType<typeof setInterval> | undefined

/** Plazo para que el segundo clic cuente como doble clic. */
export const DOUBLE_CLICK_MS = 450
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
  closed = false
  instance = randomUUID()
  let locale = savedLocale()
  let say = messagesFor(locale)
  // Clics y cambios de ajustes pasan de a uno: dos clics seguidos no leen el mismo valor viejo.
  const enqueue = inOrder()
  // Las lecturas de temas también: una respuesta vieja no revive un tema recién descartado.
  const enqueueStale = inOrder()

  const readState = async (): Promise<RecapState> => toState(await orca.settings.get())

  const publish = async (state: RecapState): Promise<void> => {
    if (closed) return // `deactivate` ya dejó el recap apagado
    writeState(state, instance)
    current = state
    await orca.host.call('statusBar.update', {
      id: 'recap',
      text: label(state),
      ...look(state),
      tooltip: hint(state, say)
    })
  }

  /** Encender pone la pieza de Claude, si falta. Devuelve por qué no se pudo; null si está. */
  const prepare = async (state: RecapState): Promise<string | null> => {
    const failure = state.enabled ? await connect() : null
    if (failure === null) return null
    return failure === 'node-missing' ? say.nodeMissing : fill(say.folderTaken, { path: shownFolder() })
  }
  /** Lo que dicen los ajustes; si no se puede cumplir, el recap queda apagado también ahí. */
  const applySettings = async (): Promise<void> => {
    const state = await readState()
    const failure = await prepare(state)
    if (failure === null) return publish(state)
    orca.log(failure)
    await publish({ ...state, enabled: false })
    await orca.settings.set('enabled', false)
  }

  const toggle = () =>
    enqueue(async () => {
      const before = await readState()
      const state = { ...before, enabled: !before.enabled }
      const failure = await prepare(state)
      if (failure !== null) return failure
      // Primero el archivo: si no se puede escribir, el ajuste queda como estaba.
      await publish(state)
      await orca.settings.set('enabled', state.enabled)
      return state.enabled ? `${describe(state, say)}. ${say.reopen}` : describe(state, say)
    })

  const cycleLevel = () =>
    enqueue(async () => {
      const before = await readState()
      const state = { ...before, level: nextLevel(before.level) }
      await publish(state)
      await orca.settings.set('level', state.level)
      return describe(state, say)
    })

  orca.commands.register('toggle', toggle)
  orca.commands.register('cycle-level', cycleLevel)

  // El botón de la barra: un clic cambia el nivel y dos seguidos encienden o apagan. El primer
  // clic espera un instante por si llega el segundo; por eso el nivel cambia con ese retraso.
  let pendingClick: ReturnType<typeof setTimeout> | undefined
  orca.commands.register('press', () => {
    if (pendingClick === undefined) {
      pendingClick = setTimeout(() => {
        pendingClick = undefined
        cycleLevel().catch((error: unknown) =>
          orca.log(`Could not change the level: ${String(error)}`)
        )
      }, DOUBLE_CLICK_MS)
      return
    }
    clearTimeout(pendingClick)
    pendingClick = undefined
    return toggle()
  })

  // Cambios hechos desde los ajustes de Orca.
  orca.settings.onDidChange(() => {
    enqueue(applySettings).catch((error: unknown) =>
      orca.log(`Could not apply the setting: ${String(error)}`)
    )
  })

  orca.panels.handle('space.open', ({ id }) => orca.host.call('workspace.open', { workspaceId: id }))

  // Temas botados: se revisan siempre, aunque el panel no se abra, porque el aviso va en la barra.
  let stale: Stale[] = []
  let postedStale = ''
  const showStale = async (spaces: Stale[]): Promise<Stale[]> => {
    stale = spaces
    const signature = JSON.stringify(spaces)
    if (signature !== postedStale) orca.panels.post('stale.changed', { spaces })
    postedStale = signature
    await orca.host.call('statusBar.update', { id: 'loose-ends', ...staleLook(spaces, Date.now(), locale) })
    return spaces
  }
  const refreshStale = async (): Promise<Stale[]> => {
    try {
      const { workspaces } = await orca.host.call('workspace.list', { includeStatus: true })
      return await showStale(staleSpaces(workspaces, Date.now(), readDismissed()))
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
      saveLocale(locale)
      await enqueue(async () => publish(current))
    }
    return { spaces: await enqueueStale(refreshStale) }
  })
  orca.panels.handle('stale.dismiss', ({ id }) =>
    enqueueStale(async () => {
      const target = stale.find((space) => space.id === id)
      if (target) writeDismissed({ ...readDismissed(), [id]: target.idleSince })
      return { spaces: await refreshStale() }
    })
  )
  // El botón de la barra lleva al tema más olvidado.
  orca.commands.register('open-oldest', async () => {
    const oldest = stale[0]
    if (!oldest) return say.emptyTitle
    await orca.host.call('workspace.open', { workspaceId: oldest.id })
    return fill(say.opened, { name: oldest.name })
  })
  if (!closed) {
    clearInterval(staleWatcher) // de una activación anterior sin `deactivate`
    staleWatcher = setInterval(() => enqueueStale(refreshStale).catch(logStaleFailure), STALE_POLL_MS)
    staleWatcher.unref()
  }

  // Un problema con el recap no deja sin avisos de temas sin cerrar.
  await enqueue(async () => {
    updateConnection()
    await applySettings()
  }).catch((error: unknown) => orca.log(`Could not start the recap: ${String(error)}`))
  await enqueueStale(refreshStale).catch(logStaleFailure)
}

/** El botón de temas botados: oculto si no hay ninguno; rojo si alguno pasó los cinco días. */
export function staleLook(spaces: readonly Stale[], now: number, locale: string) {
  const say = messagesFor(locale)
  if (spaces.length === 0) return { visible: false }
  const urgent = spaces.some(({ tone }) => tone === 'danger')
  const lines = spaces.slice(0, 5).map(({ name, idleSince }) => `${clip(name, 26)}: ${idleDays(idleSince, now, locale)}`)
  if (spaces.length > 5) lines.push(fill(say.more, { count: String(spaces.length - 5) }))
  return {
    visible: true,
    text: spaces.length === 1 ? say.one : fill(say.many, { count: String(spaces.length) }),
    icon: urgent ? ('error' as const) : ('warning' as const),
    tone: urgent ? ('danger' as const) : ('warning' as const),
    tooltip: clip(`${say.idle}\n${lines.join('\n')}\n${say.openOldest}`)
  }
}

/** Sin plugin no hay interruptor a la vista, así que el recap también se apaga. */
export function deactivate(): void {
  closed = true
  clearInterval(staleWatcher)
  staleWatcher = undefined
  // Si otra copia ya escribió el archivo (la versión nueva, al actualizar), el estado es suyo.
  const owner = stateOwner()
  if (owner !== null && owner !== instance) return
  writeState({ ...current, enabled: false }, instance)
}
