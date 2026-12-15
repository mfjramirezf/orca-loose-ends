import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const LEVELS = ['breve', 'normal', 'detallado'] as const
export type Level = (typeof LEVELS)[number]
export type RecapState = { enabled: boolean; level: Level }

/** El archivo que lee el hook `~/.claude/hooks/recap-chat.mjs` en cada mensaje. */
export function statePath(): string {
  return process.env.RECAP_CHAT_STATE ?? join(homedir(), '.claude', 'recap-chat.json')
}

/** El último recap, que deja el mismo hook al terminar cada respuesta. */
export function lastPath(): string {
  return join(dirname(statePath()), 'recap-chat-last.json')
}

export type LastRecap = { text: string; project: string }

export function readLast(): LastRecap | null {
  let raw: string
  try {
    raw = readFileSync(lastPath(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null // aún no hay recaps
    throw error
  }
  const { text, project } = JSON.parse(raw) as Partial<LastRecap>
  if (typeof text !== 'string' || typeof project !== 'string') {
    throw new Error('el último recap tiene un formato no reconocido')
  }
  return { text: text.replace(/\*\*|`/g, '').trim(), project }
}

// Topes de Orca para un elemento de la barra.
const BAR_LENGTH = 64
const TOOLTIP_LENGTH = 256

function clip(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, length - 1).replace(/\s+\S*$/, '')}…`
}

/** Lo que cabe en la barra: el cierre del recap, que es donde va el siguiente paso. */
export function headline(text: string): string {
  const lines = text.split(/\n+/).map((line) => line.replace(/^\s*[-*•]\s+/, '').trim())
  const closing = (lines.filter(Boolean).at(-1) ?? '').split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡])/u).at(-1) ?? ''
  return clip(closing.replace(/^(el )?siguiente paso( es)?:?\s*/i, 'Sigue: '), BAR_LENGTH)
}

export function tooltip(last: LastRecap): string {
  return clip(`${last.project}: ${last.text}`, TOOLTIP_LENGTH)
}

export function toState(settings: Record<string, unknown>): RecapState {
  const level = LEVELS.find((candidate) => candidate === settings.level) ?? 'normal'
  return { enabled: settings.enabled !== false, level }
}

export function nextLevel(level: Level): Level {
  return LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]
}

export function label(state: RecapState): string {
  return `Recap: ${state.enabled ? state.level : 'apagado'}`
}

/** Temporal + rename: el hook nunca alcanza a leer un archivo a medio escribir. */
export function writeState(state: RecapState): void {
  const path = statePath()
  const temporary = `${path}.${process.pid}.tmp`
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(temporary, `${JSON.stringify(state)}\n`)
  try {
    renameSync(temporary, path)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}
