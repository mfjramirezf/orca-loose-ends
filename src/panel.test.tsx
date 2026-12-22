import { assert, hostError, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

const stale = {
  id: 'v',
  name: 'tema viejo',
  project: 'mi-proyecto',
  idleSince: Date.now() - 6 * 86_400_000,
  tone: 'danger' as const
}

test('el panel lista los temas sin cerrar: un clic los abre y la X deja de avisar', async () => {
  const opened: string[] = []
  const requests = {
    'stale.list': () => ({ spaces: [stale] }),
    'stale.dismiss': () => ({ spaces: [] }),
    'space.open': ({ id }: { id: string }) => {
      if (id === 'roto') throw hostError('action_failed', 'ya no existe')
      opened.push(id)
      return { opened: true }
    }
  }
  const view = await mount(panel, { host: mockHost({ requests }) })
  for (const text of ['tema viejo', 'mi-proyecto', '6 días']) assert.ok(view.find({ text }), text)
  assert.equal(view.find({ type: 'Badge' })?.props.tone, 'danger')
  await view.press({ type: 'ListItem' })
  assert.deepEqual(opened, ['v'])

  await view.post('stale.changed', { spaces: [{ ...stale, id: 'roto' }] })
  await view.press({ type: 'ListItem' })
  assert.ok(view.find({ type: 'Callout' }))

  await view.press({ type: 'IconButton' })
  assert.equal(view.find({ type: 'Callout' }), null)
  assert.equal(view.find({ text: 'tema viejo' }), null)
  assert.equal(view.find({ type: 'EmptyState' })?.props.title, 'Nada sin cerrar')
  assert.deepEqual([...view.errors, ...view.warnings], [])
  await view.unmount()
})

test('si la lista no se puede leer, el panel lo dice', async () => {
  const requests = {
    'stale.list': () => {
      throw hostError('unavailable')
    }
  }
  const view = await mount(panel, { host: mockHost({ requests }) })
  assert.equal(view.find({ type: 'EmptyState' })?.props.title, 'No se pudieron leer los temas sin cerrar')
  await view.unmount()
})
