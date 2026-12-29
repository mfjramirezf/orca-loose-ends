import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, beforeEach, mockHost, mountWorker, test } from 'orca/testing'
import { claudeFolder, connected } from './claude'
import { LANGUAGES } from './messages'
import { hint, TOOLTIP_LIMIT } from './state'
import * as main from './worker'
import { staleLook } from './worker'

let folder = ''
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'loose ends '))
  process.env.LOOSE_ENDS_DIR = join(folder, 'datos')
  process.env.ORCA_PLUGIN_CLAUDE_SKILLS = join(folder, 'skills')
})
afterEach(() => {
  delete process.env.LOOSE_ENDS_DIR
  delete process.env.ORCA_PLUGIN_CLAUDE_SKILLS
  rmSync(folder, { recursive: true })
})

/** Corre la copia puesta en la carpeta de Claude, como la correría Claude. */
const hear = (entrypoint = 'orca') =>
  execFileSync('node', [join(claudeFolder(), 'hooks', 'hook.mjs')], {
    env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: entrypoint },
    input: '{}',
    encoding: 'utf8'
  })

test('la pieza de Claude se pone al encender el recap, no antes, y sigue el interruptor', async () => {
  const worker = await mountWorker(main, { host: mockHost({ settings: { enabled: false, level: 'short' } }) })
  try {
    assert.equal(existsSync(claudeFolder()), false)
    await worker.command('toggle')
    assert.equal(connected(), true)
    assert.match(hear(), /a single sentence/)
    assert.equal(hear('cli'), '')
    await worker.command('toggle')
    assert.equal(hear(), '')
  } finally {
    await worker.deactivate()
  }
})

test('si no se puede poner, el recap queda apagado y dice por qué', async () => {
  mkdirSync(claudeFolder(), { recursive: true })
  const host = mockHost({ settings: { enabled: true, level: 'normal' } })
  const worker = await mountWorker(main, { host })
  try {
    assert.equal(host.data().settings.enabled, false)
    assert.ok(String(await worker.command('toggle')).includes(claudeFolder()))
    assert.equal(host.data().settings.enabled, false)
  } finally {
    await worker.deactivate()
  }
})

test('un problema al guardar el recap no deja sin avisos', async () => {
  writeFileSync(join(folder, 'datos'), 'no es una carpeta')
  const host = mockHost({
    settings: { enabled: false, level: 'normal' },
    results: { 'workspace.list': { workspaces: [], truncated: false } }
  })
  const worker = await mountWorker(main, { host })
  assert.ok(host.callsOf('workspace.list').length > 0)
  await worker.deactivate().catch(() => undefined) // apagar también escribe ahí
})

test('si el plugin se desinstaló sin aviso, la pieza calla y se borra sola', async () => {
  const worker = await mountWorker(main, { host: mockHost({ settings: { enabled: true, level: 'normal' } }) })
  const path = join(folder, 'datos', 'recap.json')
  const state = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
  assert.ok(existsSync(state.home as string))
  await worker.deactivate()
  writeFileSync(path, JSON.stringify({ ...state, home: join(folder, 'no-existe') }))
  assert.equal(hear(), '')
  assert.equal(existsSync(claudeFolder()), false)
})

test('la barra cambia al idioma con que se abre el panel, y lo recuerda', async () => {
  const mount = () => {
    const host = mockHost({
      settings: { enabled: false, level: 'normal' },
      results: { 'workspace.list': { workspaces: [], truncated: false } }
    })
    return { host, worker: mountWorker(main, { host }) }
  }
  const bar = (host: ReturnType<typeof mockHost>) =>
    (host.callsOf('statusBar.update').filter((call) => (call as { id: string }).id === 'recap').at(-1) as { tooltip: string }).tooltip
  const first = mount()
  const opened = await first.worker
  await opened.request('stale.list', { locale: 'de' })
  assert.match(bar(first.host), /^Recap aus/)
  await opened.deactivate()
  const second = mount()
  await (await second.worker).deactivate()
  assert.match(bar(second.host), /^Recap aus/)
})

test('los avisos de la barra caben en el límite de Orca en todos los idiomas', () => {
  delete process.env.ORCA_PLUGIN_CLAUDE_SKILLS // la carpeta real, que es la que se muestra
  const now = Date.now()
  const spaces = Array.from({ length: 105 }, (_, index) => ({
    id: String(index), name: 'un nombre de espacio larguísimo '.repeat(3), project: null, idleSince: now - 400 * 86_400_000, tone: 'danger' as const
  }))
  for (const [language, say] of Object.entries(LANGUAGES)) {
    for (const enabled of [true, false]) {
      const text = hint({ enabled, level: 'detailed' }, say)
      assert.ok(text.length <= TOOLTIP_LIMIT && !text.endsWith('…'), `${language}: ${text.length}`)
    }
    const text = staleLook(spaces, now, language).tooltip ?? ''
    assert.ok(text.length <= TOOLTIP_LIMIT && !text.endsWith('…'), `${language}: ${text.length}`)
  }
})

test('cada idioma conserva los datos que lleva cada texto', () => {
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join()
  for (const [language, messages] of Object.entries(LANGUAGES)) {
    for (const [key, text] of Object.entries(messages)) {
      assert.equal(holes(text), holes(LANGUAGES.en[key as keyof typeof messages]), `${language}.${key}`)
    }
  }
})
