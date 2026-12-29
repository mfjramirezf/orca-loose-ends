// Monta el panel en un documento simulado, con un puente de Orca de mentira.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// El corredor de pruebas de Orca solo resuelve archivos propios: el paquete se carga por su ruta.
// Es linkedom y no un simulador más completo porque Orca no instala carpetas de más de 2000 archivos.
const { parseHTML } = await import(
  pathToFileURL(createRequire(join(process.cwd(), 'package.json')).resolve('linkedom')).href
)

type Handlers = Record<string, (input: never) => unknown>

export async function mountPanel(
  start: (bridge: never, locale: string) => () => void,
  handlers: Handlers,
  body = '',
  locale = 'es'
) {
  const window = parseHTML(`<!doctype html><html><body>${body}</body></html>`)
  Object.assign(globalThis, { document: window.document })
  // linkedom no lleva la cuenta del foco.
  let focused: unknown = null
  Object.defineProperty(window.document, 'activeElement', { get: () => focused })
  window.HTMLElement.prototype.focus = function focus() {
    focused = this
  }
  const listeners = new Map<string, (payload: unknown) => void>()
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
  const stop = start({
    request: async (name: string, input: never) => handlers[name](input),
    on: (name: string, listener: (payload: unknown) => void) => {
      listeners.set(name, listener)
      return { dispose: () => listeners.delete(name) }
    }
  } as never, locale)
  await settle()
  const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
  return {
    all,
    text: () => document.body.textContent ?? '',
    texts: (selector: string) => all(selector).map((node) => node.textContent),
    press: async (selector: string, text = '') => {
      const target = all(selector).find((node) => node.textContent?.includes(text))
      if (!target) throw new Error(`no hay ${selector} con «${text}»`)
      target.click()
      await settle()
    },
    post: (name: string, payload: unknown) => listeners.get(name)?.(payload),
    unmount: () => {
      stop()
      if (listeners.size > 0) throw new Error('quedó una suscripción abierta')
    }
  }
}
