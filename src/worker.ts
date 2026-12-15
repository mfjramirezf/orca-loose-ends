import { randomUUID } from 'node:crypto'
import type { OrcaWorkerApi } from 'orca/worker'
import { collectChats } from './history'
import type { ChatRecaps } from './protocol'
import { spacesOf } from './spaces'
import { describe, label, look, nextLevel, stateOwner, toState, writeState, type RecapState } from './state'

let current: RecapState = { enabled: false, level: 'normal' }
let closed = false
let instance = ''
let watcher: ReturnType<typeof setInterval> | undefined

/** Plazo para que el segundo clic cuente como doble clic. */
export const DOUBLE_CLICK_MS = 450
/** Cada cuánto se buscan recaps nuevos mientras el panel se ha usado. */
export const RECAPS_POLL_MS = 15_000

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  closed = false
  instance = randomUUID()
  // Clics y cambios de ajustes pasan de a uno: dos clics seguidos no leen el mismo valor viejo.
  let queue: Promise<unknown> = Promise.resolve()
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task)
    queue = result.catch(() => undefined) // el error le llega a quien encoló, no al siguiente
    return result
  }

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

  // Panel: la primera consulta arranca una revisión periódica que avisa solo si algo cambió.
  let posted = ''
  let reading: Promise<ChatRecaps[]> | undefined // una lectura a la vez, compartida
  const listWorkspaces = async () => {
    try {
      return (await orca.host.call('workspace.list')).workspaces
    } catch (error) {
      // Los recaps se leen igual; solo quedan sin enlace hasta la próxima revisión.
      orca.log(`No se pudieron leer los espacios de trabajo: ${String(error)}`)
      return []
    }
  }
  const readChats = async (): Promise<ChatRecaps[]> => {
    const [found, workspaces] = await Promise.all([collectChats(), listWorkspaces()])
    return found.map(({ folder, ...chat }) => ({ ...chat, spaces: spacesOf(folder, workspaces) }))
  }
  const refresh = (): Promise<ChatRecaps[]> => {
    reading ??= readChats()
      .then((chats) => {
        const signature = JSON.stringify(chats)
        if (signature !== posted) orca.panels.post('recaps.changed', { chats })
        posted = signature
        return chats
      })
      .finally(() => {
        reading = undefined
      })
    return reading
  }
  orca.panels.handle('recaps.list', async () => {
    if (watcher === undefined && !closed) {
      watcher = setInterval(() => {
        refresh().catch((error: unknown) => orca.log(`No se pudieron leer los recaps: ${String(error)}`))
      }, RECAPS_POLL_MS)
      watcher.unref()
    }
    return { chats: await refresh() }
  })
  orca.panels.handle('space.open', ({ id }) => orca.host.call('workspace.open', { workspaceId: id }))

  await enqueue(async () => publish(await readState()))
}

/** Sin plugin no hay interruptor a la vista, así que el recap también se apaga. */
export function deactivate(): void {
  closed = true
  clearInterval(watcher)
  watcher = undefined
  // Si otra copia ya escribió el archivo (la versión nueva, al actualizar), el estado es suyo.
  const owner = stateOwner()
  if (owner !== null && owner !== instance) return
  writeState({ ...current, enabled: false }, instance)
}
