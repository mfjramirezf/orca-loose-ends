// Panel lateral: los últimos recaps de cada chat reciente, con su proyecto y rama. Sin paso de
// compilación: Orca quita los tipos y compila el JSX al cargar el panel.
import {
  atom,
  Badge,
  Button,
  Callout,
  Collapsible,
  EmptyState,
  List,
  ListItem,
  plugin,
  read,
  RelativeTime,
  Row,
  Separator,
  set,
  Spinner,
  Stack,
  Text,
  type PanelContext
} from 'orca'
import type { ChatRecaps, Recap, Space } from './protocol'

/** Lo último que respondió el worker; null hasta la primera respuesta. */
const chats = atom<ChatRecaps[] | null>(null)
const failure = atom<string | null>(null)
/** Por qué no se pudo abrir el último espacio; null si se abrió. */
const openFailure = atom<string | null>(null)

function show(list: ChatRecaps[]): void {
  set(chats, list)
  set(failure, null)
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('recaps.changed', (payload) => show(payload.chats)))
  plugin
    .request('recaps.list')
    .then((answer) => show(answer.chats))
    .catch((error: unknown) => set(failure, String(error)))
}

async function openSpace(space: Space): Promise<void> {
  try {
    await plugin.request('space.open', { id: space.id })
    set(openFailure, null)
  } catch (error) {
    set(openFailure, `${space.name}: ${String(error)}`)
  }
}

/** El nivel detallado viene en viñetas, una por línea. */
function RecapBody({ recap, muted }: { recap: Recap; muted?: boolean }) {
  return (
    <Stack gap="xs">
      {recap.text.split('\n').map((line, index) => (
        <Text key={index} size="sm" muted={muted}>
          {line}
        </Text>
      ))}
    </Stack>
  )
}

/** Lo que se ve de un chat sin desplegar nada: de qué trabajo es y su último recap. */
function Latest({ chat }: { chat: ChatRecaps }) {
  const latest = chat.recaps[0]
  return (
    <Stack gap="xs">
      <Row justify="between" gap="sm">
        <Text weight="semibold" size="sm" truncate>
          {chat.project}
        </Text>
        <RelativeTime at={latest.at} muted />
      </Row>
      {chat.branch ? (
        <Row>
          <Badge>{chat.branch}</Badge>
        </Row>
      ) : null}
      {chat.title ? (
        <Text muted size="xs" truncate>
          {chat.title}
        </Text>
      ) : null}
      <RecapBody recap={latest} />
    </Stack>
  )
}

function Chat({ chat }: { chat: ChatRecaps }) {
  const earlier = chat.recaps.slice(1)
  const only = chat.spaces.length === 1 ? chat.spaces[0] : null
  return (
    <Stack gap="xs">
      <List>
        <ListItem onPress={only ? () => openSpace(only) : undefined}>
          <Latest chat={chat} />
        </ListItem>
      </List>
      {chat.spaces.length > 1 ? (
        <Row gap="xs" wrap>
          {chat.spaces.map((option) => (
            <Button
              key={option.id}
              size="xs"
              variant="outline"
              tooltip={`Abrir el espacio ${option.name}`}
              onPress={() => openSpace(option)}
            >
              {option.name}
            </Button>
          ))}
        </Row>
      ) : null}
      {earlier.length > 0 ? (
        <Collapsible title={earlier.length === 1 ? '1 anterior' : `${earlier.length} anteriores`}>
          <Stack gap="sm">
            {earlier.map((recap) => (
              <Stack key={recap.at} gap="xs">
                <RelativeTime at={recap.at} muted />
                <RecapBody recap={recap} muted />
              </Stack>
            ))}
          </Stack>
        </Collapsible>
      ) : null}
    </Stack>
  )
}

export default function Panel() {
  const list = read(chats)
  const error = read(failure)
  const notOpened = read(openFailure)
  if (error) return <EmptyState icon="warning" title="No se pudieron leer los recaps" description={error} />
  if (list === null) return <Spinner label="Buscando recaps" />
  if (list.length === 0) {
    return (
      <EmptyState
        icon="file-text"
        title="Sin recaps en los últimos 3 días"
        description="Aparecen aquí cuando una respuesta de Claude termina con su recap."
      />
    )
  }
  return (
    <Stack gap="md">
      {notOpened ? (
        <Callout tone="warning" title="No se pudo abrir el espacio">
          {notOpened}
        </Callout>
      ) : null}
      {list.map((chat, index) => (
        <Stack key={chat.sessionId} gap="md">
          {index > 0 ? <Separator /> : null}
          <Chat chat={chat} />
        </Stack>
      ))}
    </Stack>
  )
}
