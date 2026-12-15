// Devuelve el último recap del chat de Orca cuyo título se le pasa, como una línea JSON:
// { provider, project, recap }. Lee, sin escribir, la base de sesiones de Orca (para pasar del
// título al historial de Claude) y el final de ese historial. No llama a ningún modelo.
// Uso: node recap-actual.mjs "<título de la pestaña>"
import { DatabaseSync } from 'node:sqlite'
import { existsSync, openSync, readSync, fstatSync, closeSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'

const title = process.argv[2] ?? ''
const appData = process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming')
const print = (result) => process.stdout.write(JSON.stringify(result) + '\n')

function findRecord() {
  const db = new DatabaseSync(join(appData, 'orca', 'agent-session-domain.db'), { readOnly: true })
  try {
    // La pestaña puede anteponer el estado del chat ("Working …", "Done …"): vale el nombre que
    // calza con el final del texto de la pestaña; ante empate, el más largo y el más reciente.
    return db
      .prepare("select record_json from agent_session_records where record_json like '%conversationName%'")
      .all()
      .map((row) => JSON.parse(row.record_json))
      .filter((record) => typeof record.conversationName === 'string' && record.conversationName && title.endsWith(record.conversationName))
      .sort((a, b) => b.conversationName.length - a.conversationName.length || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]
  } finally {
    db.close()
  }
}

// Los historiales viven en la carpeta de Claude del usuario y en los perfiles que crea Orca; la
// misma sesión puede tener copia en ambos, y vale la que se escribió más recientemente.
function findTranscript(sessionId, accountHome) {
  const roots = [join(accountHome, 'projects'), join(homedir(), '.claude', 'projects')]
  const profiles = join(appData, 'orca', 'claude-profiles')
  if (existsSync(profiles)) for (const p of readdirSync(profiles)) roots.push(join(profiles, p, 'home', 'projects'))
  let newest = null
  for (const root of new Set(roots)) {
    if (!existsSync(root)) continue
    for (const dir of readdirSync(root)) {
      const file = join(root, dir, `${sessionId}.jsonl`)
      if (!existsSync(file)) continue
      const written = statSync(file).mtimeMs
      if (!newest || written > newest.written) newest = { file, written }
    }
  }
  return newest?.file ?? null
}

// Lee solo el final: los historiales pesan varios megabytes.
function readTail(file, bytes) {
  const fd = openSync(file, 'r')
  try {
    const size = fstatSync(fd).size
    const length = Math.min(size, bytes)
    const buffer = Buffer.alloc(length)
    readSync(fd, buffer, 0, length, size - length)
    return buffer.toString('utf8')
  } finally {
    closeSync(fd)
  }
}

// Las capturas de pantalla pesan cientos de KB por mensaje y alejan el último recap del final:
// se lee un tramo y, si no aparece, uno el doble de largo, hasta 32 MB.
// deuda: un chat sin recap relee hasta 32 MB cada 3 s. techo: prototipo, un chat a la vista.
// disparador: pasar la franja a uso diario; entonces releer solo si el historial cambió.
function lastRecap(file) {
  for (let bytes = 1_000_000; bytes <= 32_000_000; bytes *= 2) {
    const found = recapIn(readTail(file, bytes))
    if (found || bytes >= statSync(file).size) return found
  }
  return null
}

function recapIn(tail) {
  for (const line of tail.split('\n').reverse()) {
    if (!line.includes('"type":"assistant"') || !line.includes('Recap:**')) continue
    let entry
    try { entry = JSON.parse(line) } catch { continue }
    for (const part of entry.message?.content ?? []) {
      const text = typeof part.text === 'string' ? part.text : ''
      const start = text.lastIndexOf('**Recap:**')
      if (start < 0) continue
      const recap = text
        .slice(start + '**Recap:**'.length)
        .trim()
        .split(/\r?\n\s*\r?\n/)[0]
        .replace(/\*\*|`/g, '')
        .trim()
      return { recap, project: entry.cwd ? basename(entry.cwd) : '' }
    }
  }
  return null
}

const record = findRecord()
if (!record) {
  print({ provider: null, project: '', recap: null })
} else {
  const handle = [...(record.providerHandleChain ?? [])].reverse().find((link) => link.handle?.sessionId)?.handle
  const file = record.provider === 'claude' && handle ? findTranscript(handle.sessionId, record.accountHome?.path ?? '') : null
  const found = file ? lastRecap(file) : null
  print({ provider: record.provider, name: record.conversationName, project: found?.project ?? '', recap: found?.recap ?? null })
}
