import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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
