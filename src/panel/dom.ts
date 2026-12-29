// Piezas para dibujar el panel sin dependencias. Compartido con el otro plugin (orca-hilo y orca-loose-ends).

/** Íconos de Lucide (ISC), los mismos que usa Orca. */
const ICONS = {
  flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  pause: '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  package:
    '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="M3.29 7 12 12l8.71-5"/><path d="m7.5 4.27 9 5.15"/>',
  warning:
    '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
}
export type IconName = keyof typeof ICONS

export function icon(name: IconName): Element {
  const box = document.createElement('div')
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`
  return box.firstElementChild as Element
}

type Child = Node | string | null

/** Los textos entran siempre como texto, nunca como HTML. */
export function el(tag: string, className = '', ...children: Child[]): HTMLElement {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.append(...children.filter((child) => child !== null))
  return node
}

/** `key` devuelve el foco al mismo botón cuando el panel se vuelve a dibujar. */
export function button(key: string, className: string, onPress: () => void, ...children: Child[]): HTMLElement {
  const node = el('button', className, ...children)
  node.setAttribute('type', 'button')
  node.dataset.key = key
  node.addEventListener('click', onPress)
  return node
}

export function empty(name: IconName, title: string, description: string): HTMLElement {
  return el('div', 'empty', icon(name), el('strong', '', title), description)
}

/** Como en la barra lateral de Orca: «15s», «4m», «6h», «24d». */
export function ago(at: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - at) / 1000))
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3_600) return `${Math.floor(seconds / 60)}m`
  if (seconds < 86_400) return `${Math.floor(seconds / 3_600)}h`
  return `${Math.floor(seconds / 86_400)}d`
}

/** El idioma de las fechas; lo fija `start` al abrir el panel. */
let language = 'en'
export function speak(locale: string): void {
  language = locale
  document.documentElement.setAttribute('lang', locale)
}

export function timeSince(at: number): HTMLElement {
  const node = el('time', '', ago(at))
  node.dataset.at = String(at)
  node.setAttribute('datetime', new Date(at).toISOString())
  node.title = new Date(at).toLocaleString(language, { dateStyle: 'long', timeStyle: 'short' })
  return node
}

/** Pone al día los «hace cuánto» sin volver a dibujar el panel. */
export function refreshTimes(): void {
  for (const node of document.querySelectorAll<HTMLElement>('time[data-at]')) {
    const text = ago(Number(node.dataset.at))
    if (node.textContent !== text) node.textContent = text
  }
}

/** Cambia el contenido del panel sin perder la posición del scroll ni el foco. */
export function redraw(...children: Child[]): void {
  const top = document.querySelector('.scroll')?.scrollTop ?? 0
  const key = (document.activeElement as HTMLElement | null)?.dataset?.key
  document.body.replaceChildren(...children.filter((child) => child !== null))
  const scroll = document.querySelector('.scroll')
  if (scroll) scroll.scrollTop = top
  if (key) [...document.querySelectorAll<HTMLElement>('[data-key]')].find((node) => node.dataset.key === key)?.focus()
}
