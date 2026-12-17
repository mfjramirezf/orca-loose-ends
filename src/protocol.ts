// Contrato entre el panel y el worker: src/panel.tsx y src/worker.ts leen ambos este archivo.
export type Recap = {
  text: string
  /** Cuándo se escribió, en milisegundos. */
  at: number
}

/** Un espacio de trabajo de Orca. */
export type Space = { id: string; name: string }

/** Los últimos recaps de un chat, con lo que hace falta para saber de qué trabajo es. */
export type ChatRecaps = {
  sessionId: string
  title: string | null
  project: string
  branch: string | null
  /** Del más nuevo al más viejo; al menos uno. */
  recaps: Recap[]
  /** Dónde está el chat: vacío si ese espacio ya no existe, varios si comparten la carpeta. */
  spaces: Space[]
}

/** Un espacio abierto que lleva al menos un día sin actividad. */
export type Stale = {
  id: string
  name: string
  project: string | null
  /** Última actividad, en milisegundos. */
  idleSince: number
  /** Amarillo desde un día; rojo desde cinco. */
  tone: 'warning' | 'danger'
}

declare module 'orca' {
  interface PluginRequests {
    /** Los espacios sin actividad, del más olvidado al más reciente. */
    'stale.list': { output: { spaces: Stale[] } }
    /** Deja de avisar por un espacio hasta que tenga actividad nueva. */
    'stale.dismiss': { input: { id: string }; output: { spaces: Stale[] } }
    /** Los chats con recap, del más reciente al más antiguo. */
    'recaps.list': { output: { chats: ChatRecaps[] } }
    /** Muestra un espacio de trabajo en Orca. */
    'space.open': { input: { id: string }; output: { opened: boolean } }
  }
  interface PluginPanelEvents {
    /** Se avisa a los paneles abiertos cuando la lista cambia. */
    'recaps.changed': { chats: ChatRecaps[] }
    /** Cambió la lista de espacios sin actividad. */
    'stale.changed': { spaces: Stale[] }
  }
}
