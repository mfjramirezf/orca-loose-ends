// Sondeo: estructura del registro de Orca para un chat, buscado por un texto de su título.
// Abre la base en solo lectura. Uso: node sondear-db.mjs <ruta a agent-session-domain.db> <texto>
import { DatabaseSync } from 'node:sqlite'
const [dbPath, needle] = process.argv.slice(2)
const db = new DatabaseSync(dbPath, { readOnly: true })
const rows = db.prepare('select * from agent_session_records where record_json like ?').all(`%${needle}%`)
const shorten = (value) =>
  typeof value === 'string'
    ? value.slice(0, 100)
    : Array.isArray(value)
      ? value.slice(0, 3).map(shorten)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shorten(v)]))
        : value
for (const row of rows) {
  console.log('columnas:', Object.keys(row).join(', '))
  console.log(JSON.stringify(shorten(JSON.parse(row.record_json)), null, 1))
}
