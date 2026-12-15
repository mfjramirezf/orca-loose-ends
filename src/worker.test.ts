import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, beforeEach, mockHost, mountWorker, test } from 'orca/testing'
import { headline, readLast, toState, tooltip } from './state'
import * as main from './worker'

let folder = ''
const saved = () => JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8'))
const mountWith = (settings: Record<string, string | boolean>) =>
  mountWorker(main, { host: mockHost({ settings }) })

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'recap-chat-'))
  process.env.RECAP_CHAT_STATE = join(folder, 'state.json')
})
afterEach(() => {
  delete process.env.RECAP_CHAT_STATE
  rmSync(folder, { recursive: true })
})

test('al iniciar publica el estado guardado', async () => {
  const worker = await mountWith({ enabled: true, level: 'detallado' })
  assert.deepEqual(saved(), { enabled: true, level: 'detallado' })
  assert.deepEqual(readdirSync(folder), ['state.json'])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('el interruptor apaga y enciende sin perder el nivel', async () => {
  const worker = await mountWith({ enabled: true, level: 'breve' })
  assert.equal(await worker.command('toggle'), 'Recap: apagado')
  assert.deepEqual(saved(), { enabled: false, level: 'breve' })
  assert.equal(await worker.command('toggle'), 'Recap: breve')
  assert.deepEqual(saved(), { enabled: true, level: 'breve' })
  await worker.deactivate()
})

test('cambiar nivel recorre los tres y vuelve al primero', async () => {
  const worker = await mountWith({ enabled: true, level: 'normal' })
  assert.equal(await worker.command('cycle-level'), 'Recap: detallado')
  assert.equal(await worker.command('cycle-level'), 'Recap: breve')
  assert.equal(await worker.command('cycle-level'), 'Recap: normal')
  await worker.deactivate()
})

test('cambiar nivel no enciende un recap apagado', async () => {
  const worker = await mountWith({ enabled: false, level: 'normal' })
  await worker.command('cycle-level')
  assert.deepEqual(saved(), { enabled: false, level: 'detallado' })
  await worker.deactivate()
})

test('desactivar el plugin apaga el recap', async () => {
  const worker = await mountWith({ enabled: true, level: 'normal' })
  await worker.deactivate()
  assert.deepEqual(saved(), { enabled: false, level: 'normal' })
})

test('dos clics seguidos se anulan', async () => {
  const worker = await mountWith({ enabled: true, level: 'normal' })
  await Promise.all([worker.command('toggle'), worker.command('toggle')])
  assert.deepEqual(saved(), { enabled: true, level: 'normal' })
  await worker.deactivate()
})

test('un clic en curso no reenciende el recap al desactivar el plugin', async () => {
  const worker = await mountWith({ enabled: false, level: 'normal' })
  const click = worker.command('toggle')
  await worker.deactivate()
  await click.catch(() => undefined)
  assert.equal(saved().enabled, false)
})

test('si el archivo no se puede escribir, el ajuste no cambia', async () => {
  const host = mockHost({ settings: { enabled: true, level: 'normal' } })
  const worker = await mountWorker(main, { host })
  rmSync(join(folder, 'state.json'))
  mkdirSync(join(folder, 'state.json', 'ocupado'), { recursive: true })
  await assert.rejects(worker.command('toggle'))
  assert.equal(host.data().settings.enabled, true)
  assert.deepEqual(readdirSync(folder), ['state.json'])
  rmSync(join(folder, 'state.json'), { recursive: true })
  await worker.deactivate()
})

test('la barra muestra el cierre del recap', () => {
  assert.equal(headline('Plugin instalado. Falta probarlo.'), 'Falta probarlo.')
  assert.equal(headline('- Hecho: plugin.\n- Sigue: probarlo.'), 'Sigue: probarlo.')
  assert.equal(headline('Listo. El siguiente paso es probarlo.'), 'Sigue: probarlo.')
  const long = headline(`Listo. ${'palabra '.repeat(40)}`)
  assert.ok(long.length <= 64 && long.endsWith('palabra…'))
  assert.ok(tooltip({ project: 'demo', text: 'palabra '.repeat(80) }).length <= 256)
})

test('el último recap se lee sin marcas y su ausencia no es error', () => {
  assert.equal(readLast(), null)
  writeFileSync(
    join(folder, 'recap-chat-last.json'),
    JSON.stringify({ text: '**Hecho**: `x`.', project: 'demo', at: 1 })
  )
  assert.deepEqual(readLast(), { text: 'Hecho: x.', project: 'demo' })
})

test('ver el último muestra el recap completo, sin recortar', async () => {
  const text = 'palabra '.repeat(80).trim()
  writeFileSync(join(folder, 'recap-chat-last.json'), JSON.stringify({ text, project: 'demo' }))
  const worker = await mountWith({ enabled: true, level: 'detallado' })
  assert.equal(await worker.command('show-last'), `demo: ${text}`)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('una abreviatura no corta el cierre', () => {
  assert.equal(headline('Listo. Falta probar (p. ej. el flujo).'), 'Falta probar (p. ej. el flujo).')
})

const lastItem = (worker: Awaited<ReturnType<typeof mountWith>>) =>
  worker.host
    .callsOf('statusBar.update')
    .filter((params) => (params as { id: string }).id === 'last')
    .at(-1)

test('la barra muestra el recap encendido y lo oculta apagado', async () => {
  writeFileSync(
    join(folder, 'recap-chat-last.json'),
    JSON.stringify({ text: 'Hecho. Falta probar.', project: 'demo' })
  )
  const worker = await mountWith({ enabled: true, level: 'normal' })
  assert.deepEqual(lastItem(worker), {
    id: 'last',
    visible: true,
    text: 'Falta probar.',
    tooltip: 'demo: Hecho. Falta probar.'
  })
  await worker.command('toggle')
  assert.deepEqual(lastItem(worker), { id: 'last', visible: false })
  await worker.deactivate()
})

test('un recap ilegible no inutiliza el interruptor', async () => {
  writeFileSync(join(folder, 'recap-chat-last.json'), '{roto')
  const worker = await mountWith({ enabled: true, level: 'normal' })
  assert.deepEqual(lastItem(worker), { id: 'last', visible: false })
  assert.equal(await worker.command('toggle'), 'Recap: apagado')
  assert.equal(worker.logs.length, 1)
  await worker.deactivate()
})

test('sin ajustes guardados rige encendido y normal', () => {
  assert.deepEqual(toState({}), { enabled: true, level: 'normal' })
  assert.deepEqual(toState({ level: 'otro' }), { enabled: true, level: 'normal' })
})
