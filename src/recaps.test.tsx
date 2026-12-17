import { appendFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, beforeEach, hostError, mockHost, mount, mountWorker, test } from 'orca/testing'
import { gitPlace } from './git-place'
import { CHATS_SHOWN, collectChats, RECAPS_PER_CHAT, recapText } from './history'
import * as panel from './panel'
import { spacesOf } from './spaces'
import * as main from './worker'

let folder = ''
const NOW = Date.parse('2026-12-15T12:00:00Z')
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000)

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'recap-chat-historial-'))
  process.env.RECAP_CHAT_PROJECTS = join(folder, 'projects')
  process.env.RECAP_CHAT_STATE = join(folder, 'state.json')
})
afterEach(() => {
  delete process.env.RECAP_CHAT_PROJECTS
  delete process.env.RECAP_CHAT_STATE
  rmSync(folder, { recursive: true })
})

const answer = (text: string, when: Date) =>
  `${JSON.stringify({ type: 'assistant', timestamp: when.toISOString(), message: { content: [{ type: 'text', text }] } })}\n`

/** Un historial escrito por última vez en `when`; devuelve su ruta. */
function transcript(sessionId: string, cwd: string, body: string, when: Date): string {
  const dir = join(folder, 'projects', 'C--proyecto')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, `${sessionId}.jsonl`)
  writeFileSync(path, `${JSON.stringify({ type: 'user', cwd })}\n${body}`)
  utimesSync(path, when, when)
  return path
}

/** Un repositorio con un worktree en otra carpeta, como los que crea Orca. */
function repoWithWorktree(): { repo: string; worktree: string } {
  const repo = join(folder, 'mi-proyecto')
  const worktree = join(folder, 'copias', 'arreglo')
  const git = join(repo, '.git', 'worktrees', 'arreglo')
  mkdirSync(git, { recursive: true })
  mkdirSync(join(worktree, 'src'), { recursive: true })
  writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  writeFileSync(join(git, 'HEAD'), 'ref: refs/heads/fix/arreglo\n')
  writeFileSync(join(git, 'commondir'), '../..\n')
  writeFileSync(join(worktree, '.git'), `gitdir: ${git}\n`)
  return { repo, worktree }
}

test('el recap es el párrafo que sigue a la marca, sin formato', () => {
  assert.equal(recapText('Hecho.\n\n**Recap:** Quedó el `panel`.\n\nOtra cosa'), 'Quedó el panel.')
  assert.equal(recapText('**Recap:**\n\n- Hecho: uno\n- Sigue: dos'), '- Hecho: uno\n- Sigue: dos')
  assert.equal(recapText('Termina con un bloque que empieza con "**Recap:**" y listo'), null)
  assert.equal(recapText('Sin recap'), null)
})

test('un worktree muestra el nombre del repositorio y su propia rama', () => {
  const { repo, worktree } = repoWithWorktree()
  assert.deepEqual(gitPlace(join(worktree, 'src')), { project: 'mi-proyecto', branch: 'fix/arreglo' })
  assert.deepEqual(gitPlace(repo), { project: 'mi-proyecto', branch: 'main' })
  assert.deepEqual(gitPlace(join(folder, 'borrada')), { project: 'borrada', branch: null })
})

test('reúne los recaps de cada chat, con título, proyecto y rama', async () => {
  const { worktree } = repoWithWorktree()
  const title = `${JSON.stringify({ type: 'ai-title', aiTitle: 'Arreglar el total' })}\n`
  const body = answer('**Recap:** primero', minutesAgo(30)) + title + answer('**Recap:** segundo', minutesAgo(10))
  transcript('con', worktree, body, minutesAgo(10))
  transcript('sin', worktree, answer('Respuesta corta', minutesAgo(1)), minutesAgo(1))
  assert.deepEqual(await collectChats(NOW), [
    {
      sessionId: 'con',
      title: 'Arreglar el total',
      folder: worktree,
      project: 'mi-proyecto',
      branch: 'fix/arreglo',
      recaps: [
        { text: 'segundo', at: minutesAgo(10).getTime() },
        { text: 'primero', at: minutesAgo(30).getTime() }
      ]
    }
  ])
})

test('suma lo que se agrega al historial, aunque llegue a medio escribir', async () => {
  const path = transcript('vivo', folder, answer('**Recap:** uno', minutesAgo(9)), minutesAgo(9))
  const texts = async () => (await collectChats(NOW))[0].recaps.map((recap) => recap.text)
  assert.deepEqual(await texts(), ['uno'])
  const next = answer('**Recap:** dos', minutesAgo(5))
  appendFileSync(path, next.slice(0, 40))
  assert.deepEqual(await texts(), ['uno'])
  appendFileSync(path, next.slice(40))
  assert.deepEqual(await texts(), ['dos', 'uno'])
  for (let i = 0; i < RECAPS_PER_CHAT; i++) appendFileSync(path, answer(`**Recap:** n${i}`, minutesAgo(4)))
  assert.equal((await texts()).length, RECAPS_PER_CHAT)
})

test('muestra los chats más recientes y deja fuera los de hace más de 3 días', async () => {
  for (let i = 0; i < CHATS_SHOWN + 2; i++) {
    transcript(`c${i}`, folder, answer(`**Recap:** r${i}`, minutesAgo(i)), minutesAgo(i))
  }
  transcript('viejo', folder, answer('**Recap:** viejo', minutesAgo(5000)), minutesAgo(5000))
  const shown = (await collectChats(NOW)).map((chat) => chat.sessionId)
  assert.deepEqual(shown, Array.from({ length: CHATS_SHOWN }, (_, i) => `c${i}`))
})

const space = (id: string, path: string, hostId: string | null = 'local') => ({
  id, name: id, path, hostId, kind: 'worktree' as const, branch: null
})

test('el espacio de un chat es el más interno que contiene su carpeta, en este equipo', () => {
  const spaces = [
    space('raiz', 'C:\\dev'),
    space('app', 'C:/Dev/app'),
    space('otra-copia', 'c:\\dev\\app\\'),
    space('app-2', 'C:/dev/app-2'),
    space('remoto', 'C:/dev/app/src', 'ssh:servidor')
  ]
  const ids = (chat: string | null) => spacesOf(chat, spaces).map(({ id }) => id)
  assert.deepEqual(ids('C:\\dev\\app\\src'), ['app', 'otra-copia'])
  assert.deepEqual(ids('C:\\dev\\app-2'), ['app-2'])
  assert.deepEqual(ids('C:\\dev\\borrado'), ['raiz'])
  assert.deepEqual(ids('D:\\fuera'), [])
  assert.deepEqual(ids(null), [])
})

const workerWith = (results: Record<string, unknown>) =>
  mountWorker(main, { host: mockHost({ settings: { enabled: true, level: 'normal' }, results }) })

test('el worker dice en qué espacio está cada chat y lo abre', async () => {
  transcript('s', folder, answer('**Recap:** listo', new Date()), new Date())
  const worker = await workerWith({
    'workspace.list': { workspaces: [space('mio', folder)], truncated: false },
    'workspace.open': { opened: true }
  })
  try {
    const { chats } = await worker.request('recaps.list')
    assert.deepEqual(chats.map((chat) => chat.recaps[0].text), ['listo'])
    assert.deepEqual(chats[0].spaces, [{ id: 'mio', name: 'mio' }])
    await worker.request('space.open', { id: 'mio' })
    assert.deepEqual(worker.host.callsOf('workspace.open'), [{ workspaceId: 'mio' }])
    assert.deepEqual(worker.refusals, [])
  } finally {
    await worker.deactivate()
  }
})

test('si Orca no entrega los espacios, los recaps se muestran sin enlace', async () => {
  transcript('s', folder, answer('**Recap:** listo', new Date()), new Date())
  const worker = await workerWith({
    'workspace.list': () => {
      throw hostError('unavailable')
    }
  })
  try {
    const { chats } = await worker.request('recaps.list')
    assert.deepEqual(chats.map((chat) => [chat.recaps[0].text, chat.spaces]), [['listo', []]])
  } finally {
    await worker.deactivate()
  }
})

test('un clic en el recap abre su espacio; si la carpeta tiene varios, se elige', async () => {
  const opened: string[] = []
  const chat = { sessionId: 'a', title: null, project: 'p', branch: null, recaps: [{ text: 'Uno.', at: NOW }], spaces: [{ id: 'e1', name: 'Espacio 1' }] }
  const requests = {
    'recaps.list': () => ({ chats: [chat] }),
    'stale.list': () => ({ spaces: [] }),
    'space.open': ({ id }: { id: string }) => {
      if (id === 'roto') throw hostError('action_failed', 'ya no existe')
      opened.push(id)
      return { opened: true }
    }
  }
  const view = await mount(panel, { host: mockHost({ requests }) })
  await view.press({ type: 'ListItem' })
  assert.deepEqual(opened, ['e1'])

  await view.post('recaps.changed', { chats: [{ ...chat, spaces: [...chat.spaces, { id: 'roto', name: 'Espacio 2' }] }] })
  await view.press({ type: 'Button', text: 'Espacio 1' })
  assert.deepEqual(opened, ['e1', 'e1'])
  await view.press({ type: 'Button', text: 'Espacio 2' })
  assert.ok(view.find({ type: 'Callout' }))
  await view.press({ type: 'Button', text: 'Espacio 1' })
  assert.equal(view.find({ type: 'Callout' }), null)

  await view.post('recaps.changed', { chats: [{ ...chat, spaces: [] }] })
  assert.equal(view.find({ type: 'Button' }), null)
  assert.equal(view.find({ type: 'ListItem' })?.props.onPress, undefined)
  assert.deepEqual([...view.errors, ...view.warnings], [])
  await view.unmount()
})

test('el panel lista los temas sin cerrar: un clic los abre y la X deja de avisar', async () => {
  const opened: string[] = []
  const stale = { id: 'v', name: 'tema viejo', project: 'mi-proyecto', idleSince: Date.now() - 6 * 86_400_000, tone: 'danger' as const }
  const requests = {
    'recaps.list': () => ({ chats: [] }),
    'stale.list': () => ({ spaces: [stale] }),
    'stale.dismiss': () => ({ spaces: [] }),
    'space.open': ({ id }: { id: string }) => {
      opened.push(id)
      return { opened: true }
    }
  }
  const view = await mount(panel, { host: mockHost({ requests }) })
  for (const text of ['Sin cerrar', 'tema viejo', 'mi-proyecto', '6 días']) assert.ok(view.find({ text }), text)
  assert.equal(view.find({ type: 'Badge' })?.props.tone, 'danger')
  await view.press({ type: 'ListItem' })
  assert.deepEqual(opened, ['v'])
  await view.press({ type: 'IconButton' })
  assert.equal(view.find({ text: 'Sin cerrar' }), null)
  assert.deepEqual([...view.errors, ...view.warnings], [])
  await view.unmount()
})

test('el panel muestra proyecto, rama y recap, y se actualiza solo', async () => {
  const chat = { sessionId: 'a', title: 'Arreglar', project: 'mi-proyecto', branch: 'fix/arreglo', recaps: [{ text: 'Quedó listo.', at: NOW }], spaces: [] }
  const requests = { 'recaps.list': () => ({ chats: [chat] }), 'stale.list': () => ({ spaces: [] }) }
  const view = await mount(panel, { host: mockHost({ requests }) })
  for (const text of ['mi-proyecto', 'fix/arreglo', 'Arreglar', 'Quedó listo.']) assert.ok(view.find({ text }), text)
  await view.post('recaps.changed', { chats: [{ ...chat, recaps: [{ text: 'Publicado.', at: NOW + 1 }, ...chat.recaps] }] })
  assert.ok(view.find({ text: 'Publicado.' }))
  await view.post('recaps.changed', { chats: [] })
  assert.equal(view.find({ text: 'mi-proyecto' }), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})
