// Espacios de trabajo que siguen abiertos sin que nadie los toque: temas que quedaron botados.
import { readFileSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { HostResult } from 'orca/host'
import type { Stale } from './protocol'
import { dataPath, writeWhole } from './data'

type Workspace = HostResult<'workspace.list'>['workspaces'][number]

const DAY_MS = 24 * 60 * 60 * 1000
/** Un día completo sin actividad: primer aviso, en amarillo. */
export const WARN_AFTER_MS = DAY_MS
/** Desde aquí el aviso pasa a rojo. */
export const ALERT_AFTER_MS = 5 * DAY_MS

/**
 * La carpeta principal de un repositorio tiene su `.git` como carpeta; los worktrees, como archivo.
 * La principal es el proyecto mismo y no se cierra, así que nunca cuenta como tema botado.
 */
export function isMainCheckout(path: string): boolean {
  try {
    return statSync(join(path, '.git'), { throwIfNoEntry: false })?.isDirectory() === true
  } catch {
    return false // sin permiso o sin disco: un solo espacio no deja sin lista a los demás
  }
}

/** Cada bot de Orca tiene un espacio en `~/.orca/bots`; un bot no es un tema que se cierre. */
const isBot = (path: string) => /[\\/]\.orca[\\/]bots[\\/]/.test(path)

/**
 * Los espacios de este equipo sin actividad hace al menos un día, del más olvidado al más
 * reciente. Uno descartado vuelve a aparecer si tiene actividad nueva y otra vez se abandona.
 */
export function staleSpaces(
  workspaces: readonly Workspace[],
  now: number,
  dismissed: Readonly<Record<string, number>>,
  isMain: (path: string) => boolean = isMainCheckout
): Stale[] {
  return workspaces
    .filter(({ hostId }) => hostId === null || hostId === 'local')
    .flatMap(({ id, name, project, path, status }) => {
      const idleSince = status?.lastActivityAt
      if (!idleSince || now - idleSince < WARN_AFTER_MS) return []
      if (dismissed[id] === idleSince || isBot(path) || isMain(path)) return []
      const tone = now - idleSince >= ALERT_AFTER_MS ? 'danger' : 'warning'
      return [{ id, name, project: project ?? null, idleSince, tone } satisfies Stale]
    })
    .sort((a, b) => a.idleSince - b.idleSince)
}

/** Días completos sin actividad, en palabras del idioma pedido. */
export function idleDays(idleSince: number, now: number, locale: string): string {
  const days = Math.floor((now - idleSince) / DAY_MS)
  return new Intl.NumberFormat(locale, { style: 'unit', unit: 'day', unitDisplay: 'long' }).format(days)
}

/** Los descartes: espacio → actividad al descartarlo. */
const dismissedPath = () => dataPath('dismissed.json')

/** Un archivo dañado se aparta y se reporta: si no, cada revisión fallaría y no habría más avisos. */
export function readDismissed(report: (problem: string) => void): Record<string, number> {
  let text: string
  try {
    text = readFileSync(dismissedPath(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {} // todavía no se ha descartado nada
    throw error
  }
  let parsed: unknown = null
  try {
    parsed = JSON.parse(text)
  } catch {
    // queda en null: se trata igual que una forma desconocida
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const aside = `${dismissedPath()}.${Date.now()}.damaged`
    renameSync(dismissedPath(), aside)
    report(`The dismissed list was damaged and was set aside in ${aside}`)
    return {}
  }
  return Object.fromEntries(
    Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
  )
}

export function writeDismissed(dismissed: Record<string, number>): void {
  writeWhole(dismissedPath(), `${JSON.stringify(dismissed)}\n`)
}
