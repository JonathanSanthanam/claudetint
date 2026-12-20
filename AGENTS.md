# AGENTS.md

Claudetint is a Claude Code mod: eleven light and dark editor palettes, plus one made from the Mac's accent colour, for the Code tab of the Claude desktop app. It changes colours only, through Claude Code's official theme interface.

## If the person asks you to install it

Follow [INSTALL.md](INSTALL.md). In short:

```
claude plugin install claudetint --marketplace JonathanSanthanam/claudetint
```

- Needs Claude Code 2.1.292 or newer. On an older one: `claude plugin marketplace add JonathanSanthanam/claudetint`, then `claude plugin install claudetint@claudetint`.
- No `claude` command: the person uses only the desktop app. Tell them to click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `JonathanSanthanam/claudetint`, then **Add plugin**.
- Done when `claude plugin list` shows `claudetint@claudetint` enabled, and `/tint` in a new Code tab session opens the palette card. Mods load when a session starts: the session that ran the install does not have `/tint` yet.
- Never clone this repository into the app's folders, edit the Claude app's files or add the plugin to `~/.claude/settings.json` by hand.

## If you are changing the code

- The mod lives in `hooks/`: `register.tsx` (the `/tint` command, the card and the hooks), `palettes.ts` (the colours), `mac.ts` (the accent colours of macOS), `project-key.ts` (one choice per project). `register.test.tsx` holds the tests and the sentinels.
- `hooks/make-colors.js` is Anthropic's colour helper, copied unchanged from the plugin-authoring kit. Do not edit it; replace it with the copy from a newer Claude Code when the kit changes.
- Before a commit, both must pass, with the repository's path as the argument: `claude plugin validate <path>` with no warnings, and `claude plugin test <path>` with every test green. GitHub runs the same check on every push and every day on the newest Claude Code.
- Keep `README.md`, `INSTALL.md` and this file in step when a command, a requirement or the install changes.
- The mod stores only the names of the palettes picked, per project and per session. Keep it that way.
