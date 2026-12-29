import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Donde este plugin guarda lo suyo. */
export function dataPath(file: string): string {
  return join(process.env.LOOSE_ENDS_DIR ?? join(homedir(), '.loose-ends'), file)
}

/** Temporal + rename: quien lee nunca alcanza un archivo a medio escribir. */
export function writeWhole(path: string, text: string): void {
  const temporary = `${path}.${randomUUID()}.tmp`
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(temporary, text, { flag: 'wx' })
  try {
    renameSync(temporary, path)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}

/** Orca rechaza la actualización entera si el texto al pasar el mouse se excede. */
export const TOOLTIP_LIMIT = 256
export const clip = (text: string, limit = TOOLTIP_LIMIT) => (text.length > limit ? `${text.slice(0, limit - 1)}…` : text)

/** El idioma de la barra: el último con que se abrió el panel, porque Orca solo se lo dice a él. */
export function savedLocale(): string {
  try {
    return readFileSync(dataPath('locale'), 'utf8').trim()
  } catch {
    return Intl.DateTimeFormat().resolvedOptions().locale // el panel no se ha abierto: el del sistema
  }
}
export function saveLocale(locale: string): void {
  writeWhole(dataPath('locale'), `${locale}\n`)
}
