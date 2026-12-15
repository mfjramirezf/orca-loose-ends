// De la carpeta de un chat a los espacios de trabajo de Orca que la contienen.
import type { HostResult } from 'orca/host'
import type { Space } from './protocol'

type Workspace = HostResult<'workspace.list'>['workspaces'][number]

/** Claude y Orca escriben la misma ruta de Windows con distintas barras y mayúsculas. */
function comparable(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

/**
 * Los espacios de este equipo en cuya carpeta se abrió el chat; con espacios anidados, los más
 * internos. Son varios cuando Orca tiene más de un espacio sobre la misma carpeta: cuál de ellos
 * tiene el chat no se puede saber desde la ruta, así que se devuelven todos.
 */
export function spacesOf(folder: string | null, workspaces: readonly Workspace[]): Space[] {
  if (!folder) return []
  const chat = comparable(folder)
  const containing = workspaces
    .filter(({ hostId }) => hostId === null || hostId === 'local')
    .map(({ id, name, path }) => ({ id, name, path: comparable(path) }))
    .filter(({ path }) => path !== '' && (chat === path || chat.startsWith(`${path}/`)))
  const deepest = Math.max(...containing.map(({ path }) => path.length))
  return containing
    .filter(({ path }) => path.length === deepest)
    .map(({ id, name }) => ({ id, name }))
}
