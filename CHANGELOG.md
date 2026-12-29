# Changelog

Loose Ends and [Recap](https://github.com/mfjramirezf/orca-recap) were a single plugin until 0.12.0, so they share the
history up to there.

Versions before 0.13.1 were personal builds, renumbered here from their original 1.x and 2.x. Dates and changes are the
real ones. Only 0.13.1 and later are published.

## 0.13.1 — 2026-12-29

First public version (beta).

- A damaged file of dismissed workspaces is set aside instead of stopping every reminder.
- If Orca returns only part of the list, the count ("20+") and the panel say so.
- Dismissing with the keyboard moves on to the next row.
- Clearer empty state in Korean, Russian and Chinese.

## 0.13.0 — 2026-12-29

- The recap is now a plugin of its own. Loose Ends no longer needs a connection to Claude or Node.js.

## 0.12.0 — 2026-12-29

- Works on its own, without a hand-installed hook.
- Texts in the 11 languages of Orca.
- Long workspace names no longer keep the status bar from updating.

## 0.11.0 to 0.11.3 — 2026-12-22 to 29

- New panel design; bots no longer count.
- Outline of the panel while it loads, which now takes a fraction of a second.
- Dismissing two in a row, or a passing error, no longer leaves the list out of date.

## 0.10.0 and 0.10.1 — 2026-12-22

- The panel shows only the loose ends, and the recap is off by default.

## 0.9.0 — 2026-12-17

- Reminder of workspaces that go days without activity.

## 0.7.0 and 0.8.0 — 2026-12-15

- Panel with the recent recaps of each chat; one click opens its workspace.

## 0.4.0 to 0.6.0 — 2026-12-15

- The status bar button shows the level: click to change it, double-click to turn it on or off.
- Trials with a floating window and with the recap in the status bar, both discarded.

## 0.1.0 — 2026-12-15

- First version: switch and level of the recap in Orca's status bar.
