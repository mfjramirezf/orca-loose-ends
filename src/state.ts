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

export function toState(settings: Record<string, unknown>): RecapState {
  const level = LEVELS.find((candidate) => candidate === settings.level) ?? 'normal'
  return { enabled: settings.enabled !== false, level }
}

export function nextLevel(level: Level): Level {
  return LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]
}

// La palabra cambia de largo con el nivel, para leerlo de un vistazo en la barra.
const WORDS: Record<Level, string> = { breve: 'Rec.p', normal: 'Recap', detallado: 'Recaap' }

// «RECAP» tachado. La barra solo admite texto plano, así que el trazo es el carácter combinable
// U+0336. Va antes de cada letra: puesto después, como manda la norma, Orca lo dibuja corrido
// una letra a la derecha. En mayúsculas porque el trazo cae a media altura de la mayúscula: sobre
// minúsculas queda alto (todo comprobado en pantalla).
const STRUCK = [...'RECAP'].map((letter) => `\u0336${letter}`).join('')

/** Texto del botón en la barra inferior. */
export function label(state: RecapState): string {
  return state.enabled ? WORDS[state.level] : STRUCK
}

/** Estado en palabras: el texto al pasar el mouse y lo que responden los comandos. */
export function describe(state: RecapState): string {
  return state.enabled
    ? `Recap encendido, nivel ${state.level}`
    : `Recap apagado (nivel ${state.level} al encenderlo)`
}

/**
 * Temporal + rename: el hook nunca alcanza a leer un archivo a medio escribir. `owner` anota qué
 * copia del plugin lo escribió: al actualizarlo, la copia vieja se cierra después de que la nueva
 * ya escribió, y así sabe que el archivo ya no es suyo.
 */
export function writeState(state: RecapState, owner: string): void {
  const path = statePath()
  const temporary = `${path}.${process.pid}.${owner}.tmp`
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(temporary, `${JSON.stringify({ enabled: state.enabled, level: state.level, owner })}\n`)
  try {
    renameSync(temporary, path)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}

/** Qué copia del plugin escribió el archivo por última vez; null si no existe o no se puede leer. */
export function stateOwner(): string | null {
  try {
    const owner = JSON.parse(readFileSync(statePath(), 'utf8')).owner
    return typeof owner === 'string' ? owner : null
  } catch {
    return null
  }
}
