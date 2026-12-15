# Recap del chat

Claude cierra sus respuestas en el chat de Orca con un recap de la sesión, como el que la
terminal muestra sola. No hace llamadas adicionales a ningún modelo.

- **Botón de la barra inferior de Orca**: un clic cambia el nivel; doble clic enciende o apaga.
  Dice `Rec.p` (breve), `Recap` (normal), `Recaap` (detallado) o `Recap` con el ícono de pausa en amarillo si está apagado;
  al pasar el mouse dice el nivel.
- También desde los ajustes del plugin o la paleta ("Recap: cambiar nivel", "Recap: encender o apagar").
- Los cambios rigen desde el siguiente mensaje. Solo aplica a chats de Claude en este equipo.

## Cómo funciona

Orca no permite que un plugin escriba en el chat, así que son dos piezas:

1. Este plugin guarda la elección en `~/.claude/recap-chat.json`.
2. El hook `~/.claude/hooks/recap-chat.mjs` (evento `UserPromptSubmit`, respaldado aparte) lee ese archivo y le pide el recap a Claude. En la terminal no hace nada.

Los textos de cada nivel están en el hook; los nombres de los niveles deben coincidir en ambos.

## Desarrollo

`orca plugin test .` y `orca plugin validate .`. Tras un cambio, volver a instalar con
`orca plugin install <carpeta>`.

## Desinstalar

1. `orca plugin uninstall local.recap-chat`
2. Quitar la entrada `recap-chat.mjs` de `UserPromptSubmit` en `~/.claude/settings.json`.
3. Borrar `~/.claude/hooks/recap-chat.mjs`, `~/.claude/recap-chat.json` y la excepción del recap
   en `~/.claude/AGENTS.md`.
