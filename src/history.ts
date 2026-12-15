// Reúne los recaps recientes leyendo los historiales de Claude. Solo lee: no escribe en ellos,
// no llama a un modelo y no le pide nada a Orca.
import { existsSync } from 'node:fs'
import { open, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { gitPlace } from './git-place'
import type { ChatRecaps, Recap } from './protocol'

export const CHATS_SHOWN = 8
export const RECAPS_PER_CHAT = 4
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000
/** De un historial que se ve por primera vez se lee a lo más este tramo final. */
const FIRST_READ_BYTES = 32_000_000
/** La carpeta donde se abrió el chat viene en sus primeras líneas. */
const HEAD_BYTES = 256_000

function projectsFolder(): string {
  return process.env.RECAP_CHAT_PROJECTS ?? join(homedir(), '.claude', 'projects')
}

/** Un chat con recap y la carpeta donde se abrió. */
export type FoundChat = Omit<ChatRecaps, 'spaces'> & { folder: string | null }

type Transcript = { path: string; sessionId: string; size: number; writtenAt: number }
type Known = { readUpTo: number; folder: string | null; title: string | null; recaps: Recap[] }

// Los historiales solo crecen: de cada uno se recuerda hasta dónde se leyó y lo que se encontró.
const known = new Map<string, Known>()

/** El recap que cierra una respuesta: la marca al inicio de una línea y el párrafo que la sigue. */
export function recapText(message: string): string | null {
  const start = [...message.matchAll(/^\*\*Recap:\*\*/gm)].at(-1)
  if (!start) return null
  const text = message
    .slice(start.index + start[0].length)
    .trim()
    .split(/\r?\n\s*\r?\n/)[0]
    .replace(/\*\*|`/g, '')
    .trim()
  return text || null
}

type Line = {
  type?: string
  timestamp?: string
  cwd?: string
  aiTitle?: string
  customTitle?: string
  message?: { content?: unknown }
}

function parse(line: string): Line | null {
  try {
    return JSON.parse(line) as Line
  } catch {
    return null // un tramo puede empezar a mitad de línea
  }
}

/** Recaps y título que aparecen en un tramo de historial, en orden. */
export function scan(text: string): { recaps: Recap[]; title: string | null } {
  const recaps: Recap[] = []
  let title: string | null = null
  for (const line of text.split('\n')) {
    if (line.includes('-title"')) {
      const entry = parse(line)
      title = entry?.customTitle ?? entry?.aiTitle ?? title
    } else if (line.includes('**Recap:**') && line.includes('"type":"assistant"')) {
      const entry = parse(line)
      const content = entry?.message?.content
      if (entry?.type !== 'assistant' || !Array.isArray(content)) continue
      for (const part of content as { text?: unknown }[]) {
        const recap = typeof part.text === 'string' ? recapText(part.text) : null
        if (recap) recaps.push({ text: recap, at: Date.parse(entry.timestamp ?? '') || 0 })
      }
    }
  }
  return { recaps, title }
}

async function readRange(path: string, from: number, to: number): Promise<Buffer> {
  const file = await open(path, 'r')
  try {
    const buffer = Buffer.alloc(to - from)
    const { bytesRead } = await file.read(buffer, 0, buffer.length, from)
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

async function startingFolder(transcript: Transcript): Promise<string | null> {
  const head = await readRange(transcript.path, 0, Math.min(transcript.size, HEAD_BYTES))
  for (const line of head.toString('utf8').split('\n')) {
    const folder = line.includes('"cwd"') ? parse(line)?.cwd : undefined
    if (folder) return folder
  }
  return null
}

async function readNews(transcript: Transcript): Promise<Known> {
  let chat = known.get(transcript.path)
  if (!chat || transcript.size < chat.readUpTo) {
    chat = {
      readUpTo: Math.max(0, transcript.size - FIRST_READ_BYTES),
      folder: await startingFolder(transcript),
      title: null,
      recaps: []
    }
  }
  if (transcript.size > chat.readUpTo) {
    const bytes = await readRange(transcript.path, chat.readUpTo, transcript.size)
    // La última línea puede estar a medio escribir: se deja para la próxima lectura.
    const complete = bytes.lastIndexOf(10) + 1
    const found = scan(bytes.subarray(0, complete).toString('utf8'))
    chat = {
      ...chat,
      readUpTo: chat.readUpTo + complete,
      title: found.title ?? chat.title,
      recaps: [...chat.recaps, ...found.recaps].slice(-RECAPS_PER_CHAT)
    }
  }
  known.set(transcript.path, chat)
  return chat
}

async function recentTranscripts(root: string, now: number): Promise<Transcript[]> {
  const folders = await readdir(root)
  const perFolder = await Promise.all(
    folders.map(async (folder) => {
      const names = await readdir(join(root, folder)).catch(() => []) // un archivo suelto
      const files = names.filter((name) => name.endsWith('.jsonl'))
      return Promise.all(
        files.map(async (name) => {
          const path = join(root, folder, name)
          const { size, mtimeMs } = await stat(path)
          return { path, sessionId: name.slice(0, -'.jsonl'.length), size, writtenAt: mtimeMs }
        })
      )
    })
  )
  return perFolder
    .flat()
    .filter((transcript) => now - transcript.writtenAt < MAX_AGE_MS)
    .sort((a, b) => b.writtenAt - a.writtenAt)
}

/** Los chats con recap de los últimos días, del más reciente al más antiguo. */
export async function collectChats(now = Date.now()): Promise<FoundChat[]> {
  const root = projectsFolder()
  if (!existsSync(root)) return []
  const chats: FoundChat[] = []
  for (const transcript of await recentTranscripts(root, now)) {
    // Van por última escritura, y ningún recap es posterior a ella: con la lista llena de recaps
    // más nuevos que este archivo, los que siguen no pueden entrar.
    const oldestShown = chats.map((chat) => chat.recaps[0].at).sort((a, b) => b - a)[CHATS_SHOWN - 1]
    if (oldestShown !== undefined && oldestShown >= transcript.writtenAt) break
    const { folder, title, recaps } = await readNews(transcript)
    if (recaps.length === 0) continue
    chats.push({
      sessionId: transcript.sessionId,
      title,
      folder,
      ...gitPlace(folder),
      recaps: [...recaps].reverse()
    })
  }
  return chats.sort((a, b) => b.recaps[0].at - a.recaps[0].at).slice(0, CHATS_SHOWN)
}
