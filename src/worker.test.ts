import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, beforeEach, mockHost, mountWorker, test } from 'orca/testing'
import { label, look, toState } from './state'
import * as main from './worker'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let folder = ''
const savedWithOwner = () => JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8'))
const saved = () => {
  const { owner: _owner, ...state } = savedWithOwner()
  return state
}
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
  assert.equal(await worker.command('toggle'), 'Recap apagado (nivel breve al encenderlo)')
  assert.deepEqual(saved(), { enabled: false, level: 'breve' })
  assert.equal(await worker.command('toggle'), 'Recap encendido, nivel breve')
  assert.deepEqual(saved(), { enabled: true, level: 'breve' })
  await worker.deactivate()
})

test('cambiar nivel recorre los tres y vuelve al primero', async () => {
  const worker = await mountWith({ enabled: true, level: 'normal' })
  assert.equal(await worker.command('cycle-level'), 'Recap encendido, nivel detallado')
  assert.equal(await worker.command('cycle-level'), 'Recap encendido, nivel breve')
  assert.equal(await worker.command('cycle-level'), 'Recap encendido, nivel normal')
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

test('al actualizar, la copia vieja no apaga lo que ya escribió la nueva', async () => {
  const old = await mountWith({ enabled: true, level: 'normal' })
  writeFileSync(join(folder, 'state.json'), JSON.stringify({ enabled: true, level: 'breve', owner: 'copia-nueva' }))
  await old.deactivate()
  assert.deepEqual(savedWithOwner(), { enabled: true, level: 'breve', owner: 'copia-nueva' })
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
})

test('la palabra de la barra cambia con el nivel', () => {
  assert.equal(label({ enabled: true, level: 'breve' }), 'Rec.p')
  assert.equal(label({ enabled: true, level: 'normal' }), 'Recap')
  assert.equal(label({ enabled: true, level: 'detallado' }), 'Recaap')
  assert.equal(label({ enabled: false, level: 'detallado' }), 'Recap')
  assert.deepEqual(look({ enabled: false, level: 'detallado' }), { icon: 'pause', tone: 'warning' })
  assert.deepEqual(look({ enabled: true, level: 'breve' }), { icon: 'file-text', tone: 'neutral' })
})

test('un clic en el botón cambia el nivel tras el plazo del doble clic', async () => {
  const worker = await mountWith({ enabled: true, level: 'normal' })
  await worker.command('press')
  assert.deepEqual(saved(), { enabled: true, level: 'normal' })
  await wait(main.DOUBLE_CLICK_MS + 150)
  assert.deepEqual(saved(), { enabled: true, level: 'detallado' })
  await worker.deactivate()
})

test('doble clic en el botón enciende o apaga sin cambiar el nivel', async () => {
  const worker = await mountWith({ enabled: true, level: 'normal' })
  await worker.command('press')
  assert.equal(await worker.command('press'), 'Recap apagado (nivel normal al encenderlo)')
  await wait(main.DOUBLE_CLICK_MS + 150)
  assert.deepEqual(saved(), { enabled: false, level: 'normal' })
  await worker.deactivate()
})

test('sin ajustes guardados rige encendido y normal', () => {
  assert.deepEqual(toState({}), { enabled: true, level: 'normal' })
  assert.deepEqual(toState({ level: 'otro' }), { enabled: true, level: 'normal' })
})
