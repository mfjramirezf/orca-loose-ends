import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, beforeEach, mockHost, mountWorker, test } from 'orca/testing'
import { TOOLTIP_LIMIT } from './data'
import { LANGUAGES } from './messages'
import { isMainCheckout, readDismissed, staleSpaces } from './stale'
import * as main from './worker'
import { staleLook } from './worker'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-12-17T12:00:00Z')
let folder = ''

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'loose-ends-'))
  process.env.LOOSE_ENDS_DIR = folder
  writeFileSync(join(folder, 'locale'), 'es')
})
afterEach(() => {
  delete process.env.LOOSE_ENDS_DIR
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

test('un archivo de descartes dañado se aparta y se reporta, y los avisos siguen', () => {
  for (const damaged of ['[1]', '{']) {
    writeFileSync(join(folder, 'dismissed.json'), damaged)
    const problems: string[] = []
    assert.deepEqual(readDismissed((problem) => problems.push(problem)), {})
    assert.equal(problems.length, 1)
    assert.equal(readFileSync(problems[0].split(' set aside in ')[1], 'utf8'), damaged)
    assert.deepEqual(readDismissed(() => assert.fail('ya se apartó')), {})
  }
})

test('si Orca entrega la lista incompleta, la barra lo dice; y si el idioma no se puede guardar, el panel igual abre', async () => {
  const forgotten = { ...space('viejo', null), status: { state: 'inactive' as const, unread: false, terminalCount: 0, lastActivityAt: Date.now() - 9 * DAY } }
  rmSync(join(folder, 'locale'))
  mkdirSync(join(folder, 'locale', 'ocupado'), { recursive: true })
  const host = mockHost({ results: { 'workspace.list': { workspaces: [forgotten], truncated: true } } })
  const worker = await mountWorker(main, { host })
  try {
    const { spaces, partial } = await worker.request('stale.list', { locale: 'pt' })
    assert.equal(spaces.length, 1)
    assert.equal(partial, true)
    assert.equal((host.callsOf('statusBar.update').at(-1) as { text: string }).text, '1+ pontas soltas')
    await worker.request('stale.dismiss', { id: 'viejo' })
    assert.match(String(await worker.command('open-oldest')), /só uma parte/)
  } finally {
    await worker.deactivate()
  }
})

test('la barra cuenta los temas botados, abre el más antiguo y deja de avisar por los descartados', async () => {
  const now = Date.now()
  const at = (days: number) => ({ ...space('x', null), status: { state: 'inactive' as const, unread: false, terminalCount: 0, lastActivityAt: now - days * DAY } })
  const workspaces = [
    { ...at(2), id: 'reciente', name: 'reciente', path: join(folder, 'reciente') },
    { ...at(8), id: 'olvidado', name: 'olvidado', path: join(folder, 'olvidado') }
  ]
  const host = mockHost({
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

test('la barra cambia al idioma con que se abre el panel, y lo recuerda', async () => {
  const forgotten = { ...space('viejo', null), status: { state: 'inactive' as const, unread: false, terminalCount: 0, lastActivityAt: Date.now() - 9 * DAY } }
  const mount = () => {
    const host = mockHost({
      results: { 'workspace.list': { workspaces: [forgotten], truncated: false } }
    })
    return { host, worker: mountWorker(main, { host }) }
  }
  const bar = (host: ReturnType<typeof mockHost>) =>
    (host.callsOf('statusBar.update').filter((call) => (call as { id: string }).id === 'loose-ends').at(-1) as { tooltip: string }).tooltip
  const first = mount()
  const opened = await first.worker
  await opened.request('stale.list', { locale: 'de' })
  assert.match(bar(first.host), /^Keine Aktivität/)
  await opened.deactivate()
  const second = mount()
  await (await second.worker).deactivate()
  assert.match(bar(second.host), /^Keine Aktivität/)
})

test('los avisos de la barra caben en el límite de Orca en todos los idiomas', () => {
  const now = Date.now()
  const spaces = Array.from({ length: 105 }, (_, index) => ({
    id: String(index), name: 'un nombre de espacio larguísimo '.repeat(3), project: null, idleSince: now - 400 * 86_400_000, tone: 'danger' as const
  }))
  for (const language of Object.keys(LANGUAGES)) {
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

test('el formulario para reportar un problema propone la versión actual', () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  const { version } = JSON.parse(read('orca-plugin.json'))
  const form = read('.github/ISSUE_TEMPLATE/problem.yml')
  assert.ok(form.includes(`The latest is ${version}.`))
  assert.match(form, new RegExp(`options:\\s+- ${version.replaceAll('.', '\\.')} \\(latest\\)`))
})
