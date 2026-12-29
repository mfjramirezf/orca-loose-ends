// Panel lateral: los espacios que siguen abiertos sin actividad. Es una página y no componentes de
// Orca porque estos no bajan de 12 px ni llegan a los bordes. Sin paso de compilación: Orca quita los
// tipos al cargarlo.
import type { PluginBridgeApi } from 'orca/host'
import type { Stale, StaleList } from '../protocol'
import { messagesFor } from '../messages.ts'
import { button, el, empty, icon, redraw, refreshTimes, speak, timeSince } from './dom.ts'
import { fill } from './locale.ts'

export type Bridge = Pick<PluginBridgeApi, 'request' | 'on'>

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function start(bridge: Bridge, locale: string): () => void {
  const say = messagesFor(locale)
  speak(locale)
  document.querySelector('.skeleton')?.setAttribute('aria-label', say.loading)
  /** Del más olvidado al más reciente; null hasta la primera respuesta del worker. */
  let spaces: Stale[] | null = null
  /** Orca recortó la lista: puede haber más. */
  let partial = false
  /** Por qué no se pudo leer la lista; null si se leyó. */
  let failure: string | null = null
  /** Por qué falló el último clic; null si funcionó. */
  let actionFailure: string | null = null

  const show = (next: StaleList) => {
    spaces = next.spaces
    partial = next.partial
    failure = null
    draw()
  }

  const attempt = async (space: Stale, action: () => Promise<void>) => {
    const before = actionFailure
    try {
      await action()
      actionFailure = null
    } catch (error) {
      actionFailure = `${space.name}: ${message(error)}`
    }
    if (actionFailure !== before) draw()
  }
  const open = (space: Stale) =>
    attempt(space, async () => {
      await bridge.request('space.open', { id: space.id })
    })
  const dismiss = (space: Stale) =>
    attempt(space, async () => {
      const row = spaces?.findIndex(({ id }) => id === space.id) ?? 0
      show(await bridge.request('stale.dismiss', { id: space.id }))
      // El botón con el foco ya no existe: sigue en la fila que ocupó su lugar.
      const rest = document.querySelectorAll<HTMLElement>('.dismiss')
      if (!document.activeElement?.closest('.space')?.isConnected) rest[Math.min(row, rest.length - 1)]?.focus()
    })

  /** Un clic en la fila abre el espacio; la X deja de avisar por él. */
  const unfinished = (space: Stale) => {
    const row = button(
      `open:${space.id}`,
      'open',
      () => void open(space),
      el('span', 'dot'),
      el('span', '', el('span', 'name', space.name), space.project ? el('span', 'project', space.project) : null),
      timeSince(space.idleSince)
    )
    row.title = space.name
    const close = button(`dismiss:${space.id}`, 'dismiss', () => void dismiss(space), icon('close'))
    close.title = say.dismiss
    close.setAttribute('aria-label', fill(say.dismissOne, { name: space.name }))
    return el('li', `space ${space.tone}`, row, close)
  }

  function draw(): void {
    if (failure) {
      redraw(empty('warning', say.readFailed, failure))
      return
    }
    if (spaces === null) return // queda la silueta de index.html
    const notice = actionFailure ? el('p', 'notice', fill(say.actionFailed, { error: actionFailure })) : null
    notice?.setAttribute('role', 'alert')
    if (spaces.length === 0) {
      redraw(
        notice,
        partial ? empty('warning', say.inactive, say.partial) : empty('check', say.emptyTitle, say.emptyText)
      )
      return
    }
    redraw(
      notice,
      el('header', '', el('h2', '', say.inactive), el('span', 'count', `${spaces.length}${partial ? '+' : ''}`)),
      partial ? el('p', 'notice', say.partial) : null,
      el('ul', 'spaces scroll', ...spaces.map(unfinished))
    )
  }

  const subscription = bridge.on('stale.changed', show)
  bridge
    .request('stale.list', { locale })
    .then((answer) => {
      if (spaces === null) show(answer) // si ya llegó un aviso, es más nuevo que esta respuesta
    })
    .catch((error: unknown) => {
      if (spaces !== null) return // hay una lista buena, y más nueva
      failure = message(error)
      draw()
    })
  const clock = setInterval(refreshTimes, 60_000)
  return () => {
    clearInterval(clock)
    subscription.dispose()
  }
}
