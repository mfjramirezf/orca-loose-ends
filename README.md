# Recap del chat

Claude cierra sus respuestas en el chat de Orca con un recap de la sesión, como el que la
terminal muestra sola. Viene apagado: se enciende cuando hace falta. También avisa de los espacios
de trabajo que quedaron sin cerrar. No hace llamadas adicionales a ningún modelo.

- **Botón de la barra inferior de Orca**: un clic cambia el nivel; doble clic enciende o apaga.
  Dice `Rec.p` (breve), `Recap` (normal), `Recaap` (detallado) o `Recap` con el ícono de pausa en amarillo si está apagado;
  al pasar el mouse dice el nivel.
- También desde los ajustes del plugin o la paleta ("Recap: cambiar nivel", "Recap: encender o apagar").
- **Temas sin cerrar**: un espacio abierto que lleva un día completo sin actividad aparece en la
  barra inferior ("N sin cerrar", amarillo) y en el panel "Sin cerrar" de la barra lateral derecha; desde los cinco días, en rojo. Un
  clic en la barra abre el más antiguo; un clic en el panel, el elegido. La X del panel, que aparece al pasar el mouse sobre la fila, deja de avisar por ese espacio hasta que
  tenga actividad nueva (se guarda en `~/.claude/recap-chat-descartados.json`). No cuentan los
  bots de Orca ni las carpetas principales de los repositorios, que son el proyecto mismo. Se revisa cada 10 minutos.
- Los cambios del recap rigen desde el siguiente mensaje. Solo aplica a chats de Claude en este equipo.

## Cómo funciona

Orca no permite que un plugin escriba en el chat, así que son dos piezas:

1. Este plugin guarda la elección en `~/.claude/recap-chat.json`.
2. El hook `~/.claude/hooks/recap-chat.mjs` (evento `UserPromptSubmit`, respaldado aparte) lee ese archivo y le pide el recap a Claude. En la terminal no hace nada.

Los textos de cada nivel están en el hook; los nombres de los niveles deben coincidir en ambos.

## Accesos

- `settings:own`: guardar el interruptor y el nivel.
- `workspace:read`: saber cuándo tuvo actividad cada espacio.
- `workspace:write`: abrir un espacio. Orca lo entrega junto con renombrar, ocultar y abrir
  archivos; el plugin solo usa abrir.

## Diseño del panel

Es una página propia (`src/panel/`) y no componentes de Orca: estos no bajan de 12 px ni llegan a los
bordes. Copia las medidas de la barra lateral de Orca (títulos de 12, texto secundario de 11, tiempos
de 10) y toma los colores del tema. Si Orca cambia su estilo, se ajusta a mano en `base.css`.
`base.css`, `dom.ts` y `mount.ts` son iguales en `hilo-chat` y `recap-chat`: un cambio va en ambos.

## Créditos

- Íconos de [Lucide](https://lucide.dev) (licencia ISC).
- Tipografía [Geist](https://github.com/vercel/geist-font) (SIL OFL 1.1, en `src/panel/fonts/OFL.txt`).

## Desarrollo

`orca plugin test .` y `orca plugin validate .`. Tras un cambio, commitear y volver a instalar
desde una copia limpia, nunca desde esta carpeta:

```sh
rm -rf .orca/instalable && mkdir -p .orca/instalable
git archive HEAD | tar -x -C .orca/instalable
orca plugin install .orca/instalable
```

Orca revisa todos los archivos instalados antes de abrir el panel. Con `node_modules` adentro (1364
archivos que solo usan las pruebas) esa revisión tardaba de 3 a 13 segundos, con el panel en negro;
sin ella, unos 0,05.

## Desinstalar

1. `orca plugin uninstall local.recap-chat`
2. Quitar la entrada `recap-chat.mjs` de `UserPromptSubmit` en `~/.claude/settings.json`.
3. Borrar `~/.claude/hooks/recap-chat.mjs`, `~/.claude/recap-chat.json`,
   `~/.claude/recap-chat-descartados.json` y la excepción del recap
   en `~/.claude/AGENTS.md`.
