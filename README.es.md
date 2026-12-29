# Loose Ends

Un plugin para [Orca](https://github.com/stablyai/orca) que detecta los espacios que dejaste a medias, antes de que
olvides para qué los abriste.

[English](README.md)

> **Beta.** Funciona y se usa a diario, pero es nuevo. [Reporta un problema](https://github.com/mfjramirezf/orca-loose-ends/issues/new?template=problem.yml).

![El panel de temas sin cerrar](media/cover.png)

- **En la barra inferior**, cuántos espacios llevan un día completo sin actividad: amarillo, y rojo desde el quinto
  día. Un clic abre el más antiguo.
- **En el panel**, todos, del más antiguo al más reciente. Un clic abre uno; la X deja de avisar hasta que vuelva a
  tener actividad.
- No cuenta los bots de Orca ni la carpeta principal de cada repositorio, que es el proyecto mismo.
- **11 idiomas**, los mismos de Orca.

## Instalar

En Orca, abre Ajustes → Plugins, busca **Loose Ends** e instálalo. O ejecuta
`orca plugin install mfjramirezf/orca-loose-ends`.

Los avisos funcionan de inmediato: no hay nada que configurar.

## Qué hace en tu equipo

- **Avisos**: cada 10 minutos le pregunta a Orca cuándo tuvo actividad cada espacio local. No llama a ningún modelo.
- **Datos**: los espacios que descartaste y el idioma del panel quedan en `~/.loose-ends`. El plugin no envía nada a ninguna parte.
- **Accesos**: `workspace:read` para saber la última actividad y `workspace:write` para abrir un espacio. Orca entrega
  ese último junto con renombrar y ocultar; el plugin solo abre.

## Quitar

Desinstálalo desde Orca. La carpeta `~/.loose-ends` queda hasta que la borres.

## Ver también

[Recap](https://github.com/mfjramirezf/orca-recap) cierra las respuestas de Claude con dónde quedó el trabajo y qué sigue, y
[Hilo](https://github.com/mfjramirezf/orca-hilo) mantiene a la vista el hilo de un chat.
