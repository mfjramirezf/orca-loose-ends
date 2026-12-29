// Contrato entre el panel y el worker: ambos leen este archivo.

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

/** `partial`: Orca recortó la lista, así que puede haber más. */
export type StaleList = { spaces: Stale[]; partial: boolean }

declare module 'orca' {
  interface PluginRequests {
    /** Los espacios sin actividad, del más olvidado al más reciente. `locale`: el idioma de Orca, que la barra también usa. */
    'stale.list': { input: { locale: string }; output: StaleList }
    /** Deja de avisar por un espacio hasta que tenga actividad nueva. */
    'stale.dismiss': { input: { id: string }; output: StaleList }
    /** Muestra un espacio de trabajo en Orca. */
    'space.open': { input: { id: string }; output: { opened: boolean } }
  }
  interface PluginPanelEvents {
    /** Cambió la lista de espacios sin actividad. */
    'stale.changed': StaleList
  }
}
