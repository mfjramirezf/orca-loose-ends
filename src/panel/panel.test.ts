import { assert, test } from 'orca/testing'
import type { Stale } from '../protocol'
import { mountPanel } from './mount.ts'
import { start } from './panel.ts'

const stale: Stale = {
  id: 'v',
  name: 'tema viejo',
  project: 'mi-proyecto',
  idleSince: Date.now() - 6 * 86_400_000,
  tone: 'danger'
}

test('lista los temas sin cerrar: un clic los abre y la X deja de avisar', async () => {
  const opened: string[] = []
  const view = await mountPanel(start, {
    'stale.list': () => ({ spaces: [stale] }),
    'stale.dismiss': () => ({ spaces: [] }),
    'space.open': ({ id }: { id: string }) => {
      if (id === 'roto') throw new Error('ya no existe')
      opened.push(id)
      return { opened: true }
    }
  })
  assert.deepEqual(view.texts('.name, .project, time, .count'), ['1', 'tema viejo', 'mi-proyecto', '6d'])
  assert.equal(view.all('.space')[0].className, 'space danger')
  await view.press('.open')
  assert.deepEqual(opened, ['v'])

  view.post('stale.changed', { spaces: [{ ...stale, id: 'roto', name: '<b>roto</b>', tone: 'warning' }] })
  assert.deepEqual(view.all('b'), [])
  await view.press('.open')
  assert.ok(view.texts('.notice')[0]?.includes('ya no existe'))

  await view.press('.dismiss')
  assert.deepEqual(view.all('.notice, .space'), [])
  assert.ok(view.text().includes('Nada sin cerrar'))
  view.unmount()
})

test('al descartar con el teclado, el foco pasa a la fila siguiente', async () => {
  const rows = ['a', 'b', 'c'].map((id) => ({ ...stale, id, name: id }))
  const view = await mountPanel(start, {
    'stale.list': () => ({ spaces: rows }),
    'stale.dismiss': ({ id }: { id: string }) => ({ spaces: rows.filter((row) => row.id !== id) })
  })
  view.all('.dismiss')[1].focus()
  view.all('.dismiss')[1].click()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal((document.activeElement as HTMLElement).dataset.key, 'dismiss:c')
  view.unmount()
})

test('si la lista no se puede leer, el panel lo dice', async () => {
  const view = await mountPanel(start, {
    'stale.list': () => {
      throw new Error('no disponible')
    }
  })
  assert.ok(view.text().includes('No se pudieron leer los temas sin cerrar'))
  view.unmount()
})
