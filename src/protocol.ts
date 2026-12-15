// Contrato entre el panel y el worker: src/panel.tsx y src/worker.ts leen ambos este archivo.
export type Recap = {
  text: string
  /** Cuándo se escribió, en milisegundos. */
  at: number
}

/** Los últimos recaps de un chat, con lo que hace falta para saber de qué trabajo es. */
export type ChatRecaps = {
  sessionId: string
  title: string | null
  project: string
  branch: string | null
  /** Del más nuevo al más viejo; al menos uno. */
  recaps: Recap[]
}

declare module 'orca' {
  interface PluginRequests {
    /** Los chats con recap, del más reciente al más antiguo. */
    'recaps.list': { output: { chats: ChatRecaps[] } }
  }
  interface PluginPanelEvents {
    /** Se avisa a los paneles abiertos cuando la lista cambia. */
    'recaps.changed': { chats: ChatRecaps[] }
  }
}
