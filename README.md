# Loose Ends

A plugin for [Orca](https://github.com/stablyai/orca) that spots the workspaces you left hanging, before you forget
why you opened them.

[Español](README.es.md)

> **Beta.** It works and is used daily, but it is young. [Report a problem](https://github.com/mfjramirezf/orca-loose-ends/issues/new?template=problem.yml).

![The Loose ends panel](media/cover.png)

- **In the status bar**, how many workspaces have gone a full day without activity: yellow, and red from the fifth day.
  One click opens the oldest.
- **In the panel**, all of them, oldest first. One click opens one; the X stops reminding you until it has activity again.
- It leaves out Orca's bots and the main folder of each repository, which is the project itself.
- **11 languages**, the same as Orca.

## Install

In Orca, open Settings → Plugins, find **Loose Ends** and install it. Or run
`orca plugin install mfjramirezf/orca-loose-ends`.

The reminders work right away: there is nothing to set up.

## What it does on your computer

- **Reminders**: every 10 minutes it asks Orca when each local workspace last had activity. No model is called.
- **Data**: the workspaces you dismissed and the panel's language live in `~/.loose-ends`. The plugin sends nothing anywhere.
- **Access**: `workspace:read` to know the last activity and `workspace:write` to open a workspace. Orca grants that last one together with renaming and hiding; the plugin only opens.

## Remove

Uninstall it from Orca. `~/.loose-ends` stays until you delete it.

## Development

TypeScript with no build step. `npm install`, `orca plugin types .`, then `npm run typecheck`, `orca plugin test .`
and `orca plugin validate .`. In `src/panel`, `base.css`, `dom.ts`, `locale.ts`
and `mount.ts` are shared with [Hilo](https://github.com/mfjramirezf/orca-hilo): a change goes in both.

Texts are in `src/messages.ts`. Corrections from native speakers are very welcome.

## See also

[Recap](https://github.com/mfjramirezf/orca-recap) ends Claude's replies with where the work stands and what comes next, and
[Hilo](https://github.com/mfjramirezf/orca-hilo) keeps the thread of a chat in view.

## Credits

[MIT](LICENSE). Icons from [Lucide](https://lucide.dev) (ISC). [Geist](https://github.com/vercel/geist-font) typeface (OFL 1.1).
