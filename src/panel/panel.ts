// Panel lateral: los espacios que siguen abiertos sin actividad. Es una página y no componentes de
// Orca porque estos no bajan de 12 px ni llegan a los bordes. Sin paso de compilación: Orca quita los
// tipos al cargarlo.
import type { PluginBridgeApi } from 'orca/host'
import type { Stale } from '../protocol'
import { button, el, empty, icon, redraw, refreshTimes, timeSince } from './dom.ts'

export type Bridge = Pick<PluginBridgeApi, 'request' | 'on'>

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function start(bridge: Bridge): () => void {
  /** Del más olvidado al más reciente; null hasta la primera respuesta del worker. */
  let spaces: Stale[] | null = null
  /** Por qué no se pudo leer la lista; null si se leyó. */
  let failure: string | null = null
  /** Por qué falló el último clic; null si funcionó. */
  let actionFailure: string | null = null

  const show = (next: Stale[]) => {
    spaces = next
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
    attempt(space, async () => show((await bridge.request('stale.dismiss', { id: space.id })).spaces))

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
    close.title = 'Dejar de avisar hasta que vuelva a tener actividad'
    close.setAttribute('aria-label', `Dejar de avisar por ${space.name}`)
    return el('li', `space ${space.tone}`, row, close)
  }

  function draw(): void {
    if (failure) {
      redraw(empty('warning', 'No se pudieron leer los temas sin cerrar', failure))
      return
    }
    if (spaces === null) {
      redraw(el('p', 'loading', 'Buscando temas sin cerrar…'))
      return
    }
    const notice = actionFailure ? el('p', 'notice', `No se pudo completar la acción. ${actionFailure}`) : null
    notice?.setAttribute('role', 'alert')
    if (spaces.length === 0) {
      redraw(
        notice,
        empty('check', 'Nada sin cerrar', 'Aquí aparecen los espacios que llevan un día o más sin actividad.')
      )
      return
    }
    redraw(
      notice,
      el('header', '', el('h2', '', 'Sin actividad'), el('span', 'count', String(spaces.length))),
      el('ul', 'spaces scroll', ...spaces.map(unfinished))
    )
  }

  draw()
  const subscription = bridge.on('stale.changed', (payload) => show(payload.spaces))
  bridge
    .request('stale.list')
    .then((answer) => show(answer.spaces))
    .catch((error: unknown) => {
      failure = message(error)
      draw()
    })
  const clock = setInterval(refreshTimes, 60_000)
  return () => {
    clearInterval(clock)
    subscription.dispose()
  }
}
