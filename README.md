# Loose Ends

A plugin for [Orca](https://github.com/stablyai/orca) that spots the workspaces you left hanging, before you forget
why you opened them.

[Español](README.es.md)

> **Beta.** It works and is used daily, but it is young. [Report anything odd](https://github.com/mfjramirezf/orca-loose-ends/issues).

![The Loose ends panel](media/cover.png)

- **In the status bar**, how many workspaces have gone a full day without activity: yellow, and red from the fifth day.
  One click opens the oldest.
- **In the panel**, all of them, oldest first. One click opens one; the X stops reminding you until it has activity again.
- It leaves out Orca's bots and the main folder of each repository, which is the project itself.
- **Optional recap**: Claude ends its replies in the chat with where the work stands and what comes next, at three
  levels of detail. Off until you turn it on.
- **11 languages**, the same as Orca.

## Install

In Orca, open Settings → Plugins, find **Loose Ends** and install it. Or run
`orca plugin install mfjramirezf/orca-loose-ends`.

The reminders work right away. For the recap, double-click **Recap** in the status bar and open a new chat; one click
changes the level (`Rec.p` short, `Recap` normal, `Recaap` detailed). The recap needs [Node.js](https://nodejs.org) 18 or
later and works with Claude chats on this computer (not over SSH or in WSL).

## What it does on your computer

- **Reminders**: every 10 minutes it asks Orca when each local workspace last had activity. No model is called.
- **Recap**: Orca plugins cannot talk to Claude, so turning it on adds a small Claude Code plugin in
  `~/.claude/skills/orca-loose-ends`. Your Claude settings are not touched. The recap adds a few lines to Claude's
  replies, and those use tokens.
- **Data**: your choices live in `~/.loose-ends`. The plugin sends nothing anywhere.
- **Access**: `workspace:read` to know the last activity, `settings:own` to keep your choices and `workspace:write` to
  open a workspace. Orca grants that last one together with renaming and hiding; the plugin only opens.

## Remove

Uninstall it from Orca. If you had turned the recap on, its Claude Code plugin notices on your next message
in an Orca chat and deletes itself.

## Development

TypeScript with no build step. `npm install`, `orca plugin types .`, then `npm run typecheck`, `orca plugin test .`
and `orca plugin validate .`. `src/claude.ts` and, in `src/panel`, `base.css`, `dom.ts`, `locale.ts` and `mount.ts` are
shared with [Hilo](https://github.com/mfjramirezf/orca-hilo): a change goes in both.

Texts are in `src/messages.ts`. Corrections from native speakers are very welcome.

## Credits

[MIT](LICENSE). Icons from [Lucide](https://lucide.dev) (ISC). [Geist](https://github.com/vercel/geist-font) typeface (OFL 1.1).
