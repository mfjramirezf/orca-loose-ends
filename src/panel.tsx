// Panel lateral: los espacios que siguen abiertos sin actividad. Sin paso de compilación: Orca
// quita los tipos y compila el JSX al cargar el panel.
import {
  atom,
  Badge,
  Callout,
  EmptyState,
  IconButton,
  List,
  ListItem,
  plugin,
  read,
  Row,
  set,
  Spinner,
  Stack,
  Text,
  type PanelContext
} from 'orca'
import type { Stale } from './protocol'

/** Del más olvidado al más reciente; null hasta la primera respuesta del worker. */
const staleSpaces = atom<Stale[] | null>(null)
/** Por qué no se pudo leer la lista; null si se leyó. */
const failure = atom<string | null>(null)
/** Por qué falló el último clic; null si funcionó. */
const actionFailure = atom<string | null>(null)

function show(spaces: Stale[]): void {
  set(staleSpaces, spaces)
  set(failure, null)
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('stale.changed', (payload) => show(payload.spaces)))
  plugin
    .request('stale.list')
    .then((answer) => show(answer.spaces))
    .catch((error: unknown) => set(failure, String(error)))
}

async function attempt(space: Stale, action: () => Promise<void>): Promise<void> {
  try {
    await action()
    set(actionFailure, null)
  } catch (error) {
    set(actionFailure, `${space.name}: ${String(error)}`)
  }
}

const openSpace = (space: Stale) =>
  attempt(space, async () => {
    await plugin.request('space.open', { id: space.id })
  })

const dismiss = (space: Stale) =>
  attempt(space, async () => show((await plugin.request('stale.dismiss', { id: space.id })).spaces))

const DAY_MS = 24 * 60 * 60 * 1000

/** Un clic en la fila abre el espacio; la X deja de avisar por él. */
function Unfinished({ space }: { space: Stale }) {
  const days = Math.floor((Date.now() - space.idleSince) / DAY_MS)
  return (
    <Row gap="xs" align="center">
      <List>
        <ListItem onPress={() => openSpace(space)}>
          <Stack gap="xs">
            <Row gap="sm" align="center">
              <Badge tone={space.tone}>{days === 1 ? '1 día' : `${days} días`}</Badge>
              <Text size="xs" truncate>
                {space.name}
              </Text>
            </Row>
            {space.project ? (
              <Text muted size="xs" truncate>
                {space.project}
              </Text>
            ) : null}
          </Stack>
        </ListItem>
      </List>
      <IconButton
        icon="close"
        label={`Dejar de avisar por ${space.name}`}
        tooltip="Dejar de avisar hasta que vuelva a tener actividad"
        variant="ghost"
        size="xs"
        onPress={() => dismiss(space)}
      />
    </Row>
  )
}

export default function Panel() {
  const spaces = read(staleSpaces)
  const error = read(failure)
  const notDone = read(actionFailure)
  if (error) return <EmptyState icon="warning" title="No se pudieron leer los temas sin cerrar" description={error} />
  if (spaces === null) return <Spinner label="Buscando temas sin cerrar" />
  return (
    <Stack gap="xs">
      {notDone ? (
        <Callout tone="warning" title="No se pudo completar la acción">
          {notDone}
        </Callout>
      ) : null}
      {spaces.length === 0 ? (
        <EmptyState
          icon="check"
          title="Nada sin cerrar"
          description="Aquí aparecen los espacios que llevan un día o más sin actividad."
        />
      ) : (
        spaces.map((space) => <Unfinished key={space.id} space={space} />)
      )}
    </Stack>
  )
}
