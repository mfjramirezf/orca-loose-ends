# Recap del chat

Claude cierra sus respuestas en el chat de Orca con un recap de la sesión, como el que la
terminal muestra sola. No hace llamadas adicionales a ningún modelo.

- **Encender o apagar**: clic en `Recap: …`, en la barra inferior de Orca.
- **Último recap**: la barra muestra el siguiente paso del chat de Claude que respondió más
  recientemente. Pasar el mouse muestra el resto y un clic, el texto completo.
- **Nivel** (breve, normal, detallado): ajustes del plugin, o "Recap: cambiar nivel" en la paleta.
- Los cambios rigen desde el siguiente mensaje. Solo aplica a chats de Claude en este equipo.

## Cómo funciona

Orca no permite que un plugin escriba en el chat, así que son dos piezas:

1. Este plugin guarda la elección en `~/.claude/recap-chat.json`.
2. El hook `~/.claude/hooks/recap-chat.mjs` (evento `UserPromptSubmit`, respaldado aparte) lee ese archivo y le pide el recap a Claude. En la terminal no hace nada.
   El mismo hook, en el evento `Stop`, deja el recap en `~/.claude/recap-chat-last.json` para
   que el plugin lo muestre en la barra.

Los textos de cada nivel están en el hook; los nombres de los niveles deben coincidir en ambos.

## Desarrollo

`orca plugin test .` y `orca plugin validate .`. Tras un cambio, volver a instalar con
`orca plugin install <carpeta>`.

## Desinstalar

1. `orca plugin uninstall local.recap-chat`
2. Quitar la entrada `recap-chat.mjs` de `UserPromptSubmit` y de `Stop` en `~/.claude/settings.json`.
3. Borrar `~/.claude/hooks/recap-chat.mjs`, `~/.claude/recap-chat*.json` y la excepción del recap
   en `~/.claude/AGENTS.md`.
