import type { OrcaWorkerApi } from 'orca/worker'
import { label, nextLevel, toState, writeState, type RecapState } from './state'

let current: RecapState = { enabled: false, level: 'normal' }
let closed = false

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  closed = false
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
    writeState(state)
    current = state
    await orca.host.call('statusBar.update', {
      id: 'recap',
      text: label(state),
      tooltip: state.enabled
        ? 'Recap encendido. Clic para apagarlo.'
        : 'Recap apagado. Clic para encenderlo.'
    })
  }

  orca.commands.register('toggle', () =>
    enqueue(async () => {
      const before = await readState()
      const state = { ...before, enabled: !before.enabled }
      // Primero el archivo: si no se puede escribir, el ajuste queda como estaba.
      await publish(state)
      await orca.settings.set('enabled', state.enabled)
      return label(state)
    })
  )

  orca.commands.register('cycle-level', () =>
    enqueue(async () => {
      const before = await readState()
      const state = { ...before, level: nextLevel(before.level) }
      await publish(state)
      await orca.settings.set('level', state.level)
      return state.enabled ? label(state) : `Nivel ${state.level}; el recap sigue apagado`
    })
  )

  // Cambios hechos desde los ajustes de Orca.
  orca.settings.onDidChange(() => {
    enqueue(async () => publish(await readState())).catch((error: unknown) =>
      orca.log(`No se pudo aplicar el ajuste: ${String(error)}`)
    )
  })

  await enqueue(async () => publish(await readState()))
}

/** Sin plugin no hay interruptor a la vista, así que el recap también se apaga. */
export function deactivate(): void {
  closed = true
  writeState({ ...current, enabled: false })
}
