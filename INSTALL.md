# Install Claudetint

These steps are written for an AI agent (Claude Code, Codex, Cursor, Gemini CLI or any other) that a person asked to install Claudetint, and for the person too. Follow them in order and stop at the first step that fails.

Claudetint is a mod: a plugin that runs inside Claude Code and paints the Code tab of the Claude desktop app through its official theme interface. Claude Code installs it from this repository, which is also its marketplace. Nothing is copied by hand, and nothing in the app's own files changes.

## What it needs

- Claude Code 2.1.292 or newer for the one-line install. Mods run in the desktop app's Code tab from 2.1.286.
- The Claude desktop app, Code tab, to see the colours. In a terminal session the mod loads, but the terminal has no window for it to paint.
- Your Mac, the palette made from the accent colour, needs macOS. The other eleven palettes work anywhere the Code tab runs.

## 1. Check Claude Code

```
claude --version
```

- 2.1.292 or newer: go to step 2.
- Older than 2.1.292: run `claude update`, or use the two commands in step 2b.
- `command not found`: the person uses only the desktop app. Go to step 3.

## 2. Install from a shell

```
claude plugin install claudetint --marketplace JonathanSanthanam/claudetint
```

It adds the marketplace `claudetint` and installs the plugin `claudetint@claudetint` at user scope, so every session loads it. The person can add `--scope project` to keep it to the current project.

### 2b. Older Claude Code

```
claude plugin marketplace add JonathanSanthanam/claudetint
claude plugin install claudetint@claudetint
```

### Inside a terminal session

At the Claude Code prompt, the same install is:

```
/plugin install claudetint --marketplace JonathanSanthanam/claudetint
```

Answer `y` to add the marketplace, then pick a scope.

## 3. Install from the desktop app

`/plugin` does not run in the desktop app, and an agent cannot click for the person. Tell them to:

1. click **+** next to the prompt box, then **Plugins**;
2. choose **Add marketplace** and enter `JonathanSanthanam/claudetint`;
3. choose **Add plugin** next to Claudetint.

## 4. Check it

```
claude plugin list
```

The list shows `claudetint@claudetint` with `Status: ✔ enabled`.

Mods load when a session starts, so the session that ran the install does not have `/tint` yet. Ask the person to open a new session in the Code tab and type `/tint`.

**Done when** `claude plugin list` shows `claudetint@claudetint` enabled, and `/tint` in a new Code tab session opens a card with the palettes. If the person cannot check the window now, say that the install is done and that the colours appear in their next session.

## Use

- `/tint` opens the card. Each row has **Apply** (this project), **This session only** and **Try** (20 seconds).
- `/tint nord` applies a palette by name. `session` as the last word keeps it to this session.
- `/tint mac` paints the app with the accent colour from System Settings → Appearance.
- `/tint list` names them all. `/tint off` removes the palette.

For animated backdrops, install Anthropic's `theme-examples` plugin and pick one with `/custom-theme`. Claudetint keeps its palette over them.

## Update

```
claude plugin update claudetint@claudetint
```

Then open a new session.

## Uninstall

```
claude plugin uninstall claudetint@claudetint
claude plugin marketplace remove claudetint
```

The second command is optional: it removes the marketplace too.

## Troubleshooting

**`/tint` is not there.** Open a new session: mods load at the start. Run `claude plugin list` and check that the plugin is enabled. If it shows as disabled, run `claude plugin enable claudetint@claudetint`.

**Claude Code rejects `--marketplace`.** It is older than 2.1.292. Use step 2b.

**`/tint` says the palette will appear later.** Another plugin, such as `theme-examples`, is drawing a backdrop, and only that plugin can draw it again. The palette is saved and appears with its next backdrop or in a new session.

**`/tint mac` says the accent colour can be read only on a Mac.** Pick one of the other eleven palettes.

**`/tint` says it failed on a Claude Code version.** A Claude Code update changed something the mod uses. Check [the open issues](https://github.com/JonathanSanthanam/claudetint/issues): a check runs every day and opens one when an update breaks the mod. If none is open, open one with the message.

## What not to do

- Do not clone the repository into the app's folders, and do not edit files inside the Claude app. Claudetint goes in through Claude Code's plugin installer only.
- Do not edit `~/.claude/settings.json` by hand to add it. The commands above write it.
- Do not use `sudo`.
- Do not install it under its old name, `palettes-for-claude-code`. If that one is installed, uninstall it first: `claude plugin uninstall palettes-for-claude-code`.
