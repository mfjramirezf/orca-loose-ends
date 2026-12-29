import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, beforeEach, mockHost, mountWorker, test } from 'orca/testing'
import { isMainCheckout, readDismissed, staleSpaces } from './stale'
import * as main from './worker'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-12-17T12:00:00Z')
let folder = ''

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'recap-chat-botados-'))
  process.env.LOOSE_ENDS_DIR = folder
  process.env.ORCA_PLUGIN_CLAUDE_SKILLS = join(folder, 'skills')
  writeFileSync(join(folder, 'locale'), 'es')
})
afterEach(() => {
  delete process.env.LOOSE_ENDS_DIR
  delete process.env.ORCA_PLUGIN_CLAUDE_SKILLS
  rmSync(folder, { recursive: true })
})

/** Un espacio de este equipo cuya última actividad fue hace `days` días. */
const space = (id: string, days: number | null, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'worktree' as const,
  name: id,
  project: 'proyecto',
  path: join(folder, id),
  branch: null,
  hostId: 'local',
  status: { state: 'inactive' as const, unread: false, terminalCount: 0, lastActivityAt: days === null ? null : NOW - days * DAY },
  ...extra
})
const never = () => false

test('avisa desde el día completo, en rojo desde el quinto, del más olvidado al más reciente', () => {
  const found = staleSpaces([space('hoy', 0.9), space('ayer', 1), space('semana', 7), space('cuatro', 4.9)], NOW, {}, never)
  assert.deepEqual(
    found.map(({ id, tone }) => [id, tone]),
    [['semana', 'danger'], ['cuatro', 'warning'], ['ayer', 'warning']]
  )
})

test('no cuenta la carpeta principal, los bots, otros equipos ni espacios sin dato de actividad', () => {
  const workspaces = [space('principal', 9), space('remoto', 9, { hostId: 'ssh:servidor' }), space('sin-dato', null), space('fecha-vacia', NOW / DAY), space('bot', 9, { path: 'C:\\Users\\x\\.orca\\bots\\seguridad' }), space('suelto', 9, { hostId: null })]
  const found = staleSpaces(workspaces, NOW, {}, (path) => path.endsWith('principal'))
  assert.deepEqual(found.map(({ id }) => id), ['suelto'])
})

test('uno descartado vuelve si tiene actividad nueva y otra vez se abandona', () => {
  const dismissed = { viejo: NOW - 3 * DAY }
  assert.deepEqual(staleSpaces([space('viejo', 3)], NOW, dismissed, never), [])
  assert.deepEqual(staleSpaces([space('viejo', 2)], NOW, dismissed, never).map(({ id }) => id), ['viejo'])
})

test('la carpeta principal se reconoce porque su .git es una carpeta', () => {
  mkdirSync(join(folder, 'repo', '.git'), { recursive: true })
  mkdirSync(join(folder, 'copia'), { recursive: true })
  writeFileSync(join(folder, 'copia', '.git'), 'gitdir: ../repo/.git/worktrees/copia\n')
  assert.equal(isMainCheckout(join(folder, 'repo')), true)
  assert.equal(isMainCheckout(join(folder, 'copia')), false)
  assert.equal(isMainCheckout(join(folder, 'no-existe')), false)
})

test('un archivo de descartes dañado se reporta, no se ignora', () => {
  writeFileSync(join(folder, 'dismissed.json'), '[1]')
  assert.throws(() => readDismissed())
})

test('la barra cuenta los temas botados, abre el más antiguo y deja de avisar por los descartados', async () => {
  const now = Date.now()
  const at = (days: number) => ({ ...space('x', null), status: { state: 'inactive' as const, unread: false, terminalCount: 0, lastActivityAt: now - days * DAY } })
  const workspaces = [
    { ...at(2), id: 'reciente', name: 'reciente', path: join(folder, 'reciente') },
    { ...at(8), id: 'olvidado', name: 'olvidado', path: join(folder, 'olvidado') }
  ]
  const host = mockHost({
    settings: { enabled: true, level: 'normal' },
    results: { 'workspace.list': { workspaces, truncated: false }, 'workspace.open': { opened: true } }
  })
  const worker = await mountWorker(main, { host })
  try {
    const bar = () => host.callsOf('statusBar.update').filter((call) => (call as { id: string }).id === 'loose-ends').at(-1) as Record<string, unknown>
    assert.equal(bar().text, '2 sin cerrar')
    assert.equal(bar().tone, 'danger')
    assert.match(String(bar().tooltip), /olvidado: 8 días\nreciente: 2 días/)

    await worker.command('open-oldest')
    assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'olvidado' }])

    const { spaces } = await worker.request('stale.dismiss', { id: 'olvidado' })
    assert.deepEqual(spaces.map(({ id }) => id), ['reciente'])
    assert.equal(bar().text, '1 sin cerrar')
    assert.equal(bar().tone, 'warning')

    await worker.request('stale.dismiss', { id: 'reciente' })
    assert.equal(bar().visible, false)
    assert.deepEqual(worker.refusals, [])
  } finally {
    await worker.deactivate()
  }
})

test('tras un fallo de lectura, la siguiente lista buena se avisa aunque nada haya cambiado', async () => {
  let broken = false
  const worker = await mountWorker(main, {
    host: mockHost({
      settings: { enabled: false, level: 'normal' },
      results: {
        'workspace.list': () => {
          if (broken) throw new Error('no disponible')
          return { workspaces: [], truncated: false }
        }
      }
    })
  })
  try {
    await worker.request('stale.list', { locale: 'es' })
    broken = true
    await assert.rejects(worker.request('stale.list', { locale: 'es' }))
    broken = false
    const before = worker.posts.length
    await worker.request('stale.list', { locale: 'es' })
    assert.equal(worker.posts.length, before + 1)
  } finally {
    await worker.deactivate()
  }
})

test('dos descartes seguidos no reviven el primero aunque Orca responda en desorden', async () => {
  const at = Date.now() - 2 * DAY
  const workspaces = ['a', 'b'].map((id) => ({
    ...space(id, null),
    path: join(folder, id),
    status: { state: 'inactive' as const, unread: false, terminalCount: 0, lastActivityAt: at }
  }))
  let delay = 0
  const worker = await mountWorker(main, {
    host: mockHost({
      settings: { enabled: false, level: 'normal' },
      results: {
        'workspace.list': async () => {
          const wait = delay
          delay = 0 // solo la primera lectura es lenta
          await new Promise((resolve) => setTimeout(resolve, wait))
          return { workspaces, truncated: false }
        }
      }
    })
  })
  try {
    const answers: string[][] = []
    const dismiss = async (id: string) => {
      const { spaces } = await worker.request('stale.dismiss', { id })
      answers.push(spaces.map((left) => left.id))
    }
    delay = 40
    await Promise.all([dismiss('a'), dismiss('b')])
    assert.deepEqual(answers, [['b'], []])
  } finally {
    await worker.deactivate()
  }
})
