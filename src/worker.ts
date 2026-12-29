import { randomUUID } from 'node:crypto'
import type { OrcaWorkerApi } from 'orca/worker'
import type { Stale } from './protocol'
import { idleDays, readDismissed, staleSpaces, writeDismissed } from './stale'
import { describe, label, look, nextLevel, stateOwner, toState, writeState, type RecapState } from './state'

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
      tooltip: `${describe(state)}. Clic: cambiar nivel. Doble clic: ${state.enabled ? 'apagar' : 'encender'}.`
    })
  }

  const toggle = () =>
    enqueue(async () => {
      const before = await readState()
      const state = { ...before, enabled: !before.enabled }
      // Primero el archivo: si no se puede escribir, el ajuste queda como estaba.
      await publish(state)
      await orca.settings.set('enabled', state.enabled)
      return describe(state)
    })

  const cycleLevel = () =>
    enqueue(async () => {
      const before = await readState()
      const state = { ...before, level: nextLevel(before.level) }
      await publish(state)
      await orca.settings.set('level', state.level)
      return describe(state)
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
          orca.log(`No se pudo cambiar el nivel: ${String(error)}`)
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
    enqueue(async () => publish(await readState())).catch((error: unknown) =>
      orca.log(`No se pudo aplicar el ajuste: ${String(error)}`)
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
    await orca.host.call('statusBar.update', { id: 'pendientes', ...staleLook(spaces, Date.now()) })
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
  const logStaleFailure = (error: unknown) => orca.log(`No se pudieron revisar los temas botados: ${String(error)}`)
  orca.panels.handle('stale.list', async () => ({ spaces: await enqueueStale(refreshStale) }))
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
    if (!oldest) return 'No hay temas botados'
    await orca.host.call('workspace.open', { workspaceId: oldest.id })
    return `Abierto ${oldest.name}`
  })
  if (!closed) {
    clearInterval(staleWatcher) // de una activación anterior sin `deactivate`
    staleWatcher = setInterval(() => enqueueStale(refreshStale).catch(logStaleFailure), STALE_POLL_MS)
    staleWatcher.unref()
  }

  await enqueue(async () => publish(await readState()))
  await enqueueStale(refreshStale).catch(logStaleFailure)
}

/** El botón de temas botados: oculto si no hay ninguno; rojo si alguno pasó los cinco días. */
export function staleLook(spaces: readonly Stale[], now: number) {
  if (spaces.length === 0) return { visible: false }
  const urgent = spaces.some(({ tone }) => tone === 'danger')
  const lines = spaces.slice(0, 5).map(({ name, idleSince }) => `${name}: ${idleDays(idleSince, now)}`)
  if (spaces.length > 5) lines.push(`y ${spaces.length - 5} más`)
  return {
    visible: true,
    text: spaces.length === 1 ? '1 sin cerrar' : `${spaces.length} sin cerrar`,
    icon: urgent ? ('error' as const) : ('warning' as const),
    tone: urgent ? ('danger' as const) : ('warning' as const),
    tooltip: `Sin actividad:\n${lines.join('\n')}\nClic: abrir el más antiguo.`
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
