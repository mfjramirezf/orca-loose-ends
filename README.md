# Recap del chat

Claude cierra sus respuestas en el chat de Orca con un recap de la sesión, como el que la
terminal muestra sola. No hace llamadas adicionales a ningún modelo.

- **Botón de la barra inferior de Orca**: un clic cambia el nivel; doble clic enciende o apaga.
  Dice `Rec.p` (breve), `Recap` (normal), `Recaap` (detallado) o `Recap` con el ícono de pausa en amarillo si está apagado;
  al pasar el mouse dice el nivel.
- También desde los ajustes del plugin o la paleta ("Recap: cambiar nivel", "Recap: encender o apagar").
- **Panel "Recaps"** (barra lateral derecha): los 8 chats con recap más recientes de los últimos
  3 días, cada uno con proyecto, rama, título y su último recap; los 3 anteriores van plegados.
  Se revisa cada 15 segundos. Lee los historiales de `~/.claude/projects`, sin gastar tokens.
  La rama es la que tiene hoy la carpeta del chat.
- **Clic en un recap**: abre el espacio de trabajo del chat. Orca no deja que un plugin abra un chat
  exacto, así que con varios chats en el espacio la pestaña se elige a mano. Si varios espacios
  comparten la carpeta, el recap muestra un botón por cada uno; si el espacio ya no existe, no
  hay enlace.
- **Temas sin cerrar**: un espacio abierto que lleva un día completo sin actividad aparece en la
  barra inferior ("N sin cerrar", amarillo) y arriba del panel; desde los cinco días, en rojo. Un
  clic en la barra abre el más antiguo. La X del panel deja de avisar por ese espacio hasta que
  tenga actividad nueva (se guarda en `~/.claude/recap-chat-descartados.json`). No cuentan las
  carpetas principales de los repositorios, que son el proyecto mismo. Se revisa cada 10 minutos.
- Los cambios rigen desde el siguiente mensaje. Solo aplica a chats de Claude en este equipo.

## Cómo funciona

Orca no permite que un plugin escriba en el chat, así que son dos piezas:

1. Este plugin guarda la elección en `~/.claude/recap-chat.json`.
2. El hook `~/.claude/hooks/recap-chat.mjs` (evento `UserPromptSubmit`, respaldado aparte) lee ese archivo y le pide el recap a Claude. En la terminal no hace nada.

Los textos de cada nivel están en el hook; los nombres de los niveles deben coincidir en ambos.

## Accesos

- `settings:own`: guardar el interruptor y el nivel.
- `workspace:read`: saber en qué espacio está la carpeta de cada chat y cuándo tuvo actividad cada
  espacio.
- `workspace:write`: abrir ese espacio. Orca lo entrega junto con renombrar, ocultar y abrir
  archivos; el plugin solo usa abrir.

## Desarrollo

`orca plugin test .` y `orca plugin validate .`. Tras un cambio, volver a instalar con
`orca plugin install <carpeta>`.

## Desinstalar

1. `orca plugin uninstall local.recap-chat`
2. Quitar la entrada `recap-chat.mjs` de `UserPromptSubmit` en `~/.claude/settings.json`.
3. Borrar `~/.claude/hooks/recap-chat.mjs`, `~/.claude/recap-chat.json` y la excepción del recap
   en `~/.claude/AGENTS.md`.
