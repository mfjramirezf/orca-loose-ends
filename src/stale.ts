// Espacios de trabajo que siguen abiertos sin que nadie los toque: temas que quedaron botados.
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { HostResult } from 'orca/host'
import type { Stale } from './protocol'
import { statePath } from './state'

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
  return statSync(join(path, '.git'), { throwIfNoEntry: false })?.isDirectory() === true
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

/** Días completos sin actividad, en palabras. */
export function idleDays(idleSince: number, now: number): string {
  const days = Math.floor((now - idleSince) / DAY_MS)
  return days === 1 ? '1 día' : `${days} días`
}

/** Los descartes viven junto al archivo de estado del recap: espacio → actividad al descartarlo. */
function dismissedPath(): string {
  return join(dirname(statePath()), 'recap-chat-descartados.json')
}

export function readDismissed(): Record<string, number> {
  let text: string
  try {
    text = readFileSync(dismissedPath(), 'utf8')
  } catch {
    return {} // todavía no se ha descartado nada
  }
  const parsed: unknown = JSON.parse(text)
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${dismissedPath()} no tiene la forma esperada`)
  }
  return Object.fromEntries(
    Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
  )
}

/** Temporal + rename, igual que el archivo de estado. */
export function writeDismissed(dismissed: Record<string, number>): void {
  const path = dismissedPath()
  const temporary = `${path}.${process.pid}.tmp`
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(temporary, `${JSON.stringify(dismissed)}\n`)
  try {
    renameSync(temporary, path)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}
