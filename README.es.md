# Loose Ends

Un plugin para [Orca](https://github.com/stablyai/orca) que detecta los espacios que dejaste a medias, antes de que
olvides para qué los abriste.

[English](README.md)

> **Beta.** Funciona y se usa a diario, pero es nuevo. [Cuéntanos si ves algo raro](https://github.com/mfjramirezf/orca-loose-ends/issues).

![El panel de temas sin cerrar](media/cover.png)

- **En la barra inferior**, cuántos espacios llevan un día completo sin actividad: amarillo, y rojo desde el quinto
  día. Un clic abre el más antiguo.
- **En el panel**, todos, del más antiguo al más reciente. Un clic abre uno; la X deja de avisar hasta que vuelva a
  tener actividad.
- No cuenta los bots de Orca ni la carpeta principal de cada repositorio, que es el proyecto mismo.
- **Recap opcional**: Claude cierra sus respuestas en el chat con dónde quedó el trabajo y qué sigue, en tres niveles de
  detalle. Viene apagado.
- **11 idiomas**, los mismos de Orca.

## Instalar

En Orca, abre Ajustes → Plugins, busca **Loose Ends** e instálalo. O ejecuta
`orca plugin install mfjramirezf/orca-loose-ends`.

Los avisos funcionan de inmediato. Para el recap, haz doble clic en **Recap** en la barra inferior y abre un chat nuevo;
un clic cambia el nivel (`Rec.p` breve, `Recap` normal, `Recaap` detallado). El recap necesita
[Node.js](https://nodejs.org) 18 o posterior y funciona con los chats de Claude en este equipo (no por SSH ni en WSL).

## Qué hace en tu equipo

- **Avisos**: cada 10 minutos le pregunta a Orca cuándo tuvo actividad cada espacio local. No llama a ningún modelo.
- **Recap**: los plugins de Orca no pueden hablarle a Claude, así que al encenderlo se agrega un pequeño plugin de
  Claude Code en `~/.claude/skills/orca-loose-ends`. No toca tus ajustes de Claude. El recap agrega unas líneas a las
  respuestas, y esas gastan tokens.
- **Datos**: tus elecciones quedan en `~/.loose-ends`. El plugin no envía nada a ninguna parte.
- **Accesos**: `workspace:read` para saber la última actividad, `settings:own` para guardar tus elecciones y
  `workspace:write` para abrir un espacio. Orca entrega ese último junto con renombrar y ocultar; el plugin solo abre.

## Quitar

Desinstálalo desde Orca. Si habías encendido el recap, su plugin de Claude Code lo nota en tu siguiente mensaje
en un chat de Orca y se borra solo.
