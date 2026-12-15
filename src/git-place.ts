// De la carpeta de un chat a su proyecto y rama, leyendo los archivos de Git sin ejecutarlo.
import { readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

export type Place = { project: string; branch: string | null }

function read(path: string): string | null {
  try {
    return readFileSync(path, 'utf8').trim()
  } catch {
    return null
  }
}

/** La carpeta `.git` que rige a `folder`: la propia, o la que señala el archivo de un worktree. */
function gitFolder(folder: string): { git: string; root: string } | null {
  for (let root = folder; ; root = dirname(root)) {
    const dotGit = join(root, '.git')
    const found = statSync(dotGit, { throwIfNoEntry: false })
    if (found?.isDirectory()) return { git: dotGit, root }
    const pointer = found ? read(dotGit)?.match(/^gitdir: (.+)$/m)?.[1] : undefined
    if (pointer) return { git: resolve(root, pointer), root }
    if (dirname(root) === root) return null
  }
}

/** Sin Git (o con la carpeta ya borrada) el proyecto es el nombre de la carpeta, sin rama. */
export function gitPlace(folder: string | null): Place {
  if (!folder) return { project: 'Sin proyecto', branch: null }
  const found = gitFolder(folder)
  if (!found) return { project: basename(folder), branch: null }
  // En un worktree, `commondir` lleva al `.git` del repositorio principal, que da el nombre.
  const common = read(join(found.git, 'commondir'))
  const project = basename(common ? dirname(resolve(found.git, common)) : found.root)
  const branch = read(join(found.git, 'HEAD'))?.match(/^ref: refs\/heads\/(.+)$/)?.[1] ?? null
  return { project, branch }
}
