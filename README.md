<p align="center"><img src=".claude-plugin/icon.png" width="120" alt="Claudetint logo: three colour swatch cards fanned out"></p>

# Claudetint

[![Claude Code compatibility](https://github.com/JonathanSanthanam/claudetint/actions/workflows/claude-code-compat.yml/badge.svg)](https://github.com/JonathanSanthanam/claudetint/actions/workflows/claude-code-compat.yml)

Eleven classic editor palettes for the Code tab of the Claude desktop app: Rosé Pine, Gruvbox, Tokyo Night, Nord, Catppuccin, Kanagawa, Solarized, Ayu, Everforest, Flexoki and Monokai, each with a light and a dark variant. A twelfth, Your Mac, is made from the accent colour you picked in macOS.

Claudetint changes the colours and nothing else. Keep Anthropic's `theme-examples` plugin for the animated backdrops: when it sets a backdrop, Claudetint lays your palette over it instead of replacing it.

![Trying Gruvbox from the card](images/hero.png)

## Install

You can ask your AI agent: "Install Claudetint from github.com/JonathanSanthanam/claudetint." Claude, Codex and other agents find their steps in [INSTALL.md](INSTALL.md) and [AGENTS.md](AGENTS.md).

By hand, at the prompt of a terminal session:

```
/plugin install claudetint --marketplace JonathanSanthanam/claudetint
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```
claude plugin install claudetint --marketplace JonathanSanthanam/claudetint
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `JonathanSanthanam/claudetint`, then Add plugin.

Claudetint needs a Claude Code build with mods (function-hook plugins) and the desktop app's Code tab for the colours. A check runs every day against the newest Claude Code release and opens an issue when an update breaks the mod.

## Use

- `/tint` opens a card with every palette and a light and a dark swatch. Each row has **Apply** (this project), **This session only**, and **Try** (20 seconds).
- `/tint nord` applies a palette by name. Add `session` as the last word to keep it to this session: `/tint rose pine session`.
- `/tint mac` paints the app in Apple's greys with your accent colour (System Settings → Appearance → Accent colour). Change the accent and the app follows at your next message.
- `/tint list` names them all. `/tint off` removes the palette.

![The same window in Solarized, Rosé Pine, Nord and Catppuccin](images/palettes.png)

## With animated backdrops

Install `theme-examples` from Anthropic's official marketplace and pick a backdrop with `/custom-theme`. The palette stays on.

Only the plugin that set a backdrop can draw it again. So if you change the palette while a `theme-examples` backdrop is on screen, Claudetint saves the new palette and waits. It appears the next time `theme-examples` sets a backdrop, or in a new session. If `theme-examples` removes its backdrop, the palette stays.

## Upgrading

- From 0.2: the command is now `/tint`. The backdrops copied from `theme-examples` are gone, and so is `/fireworks`. Install `theme-examples` for both. Your saved palettes carry over.
- Claudetint was first published as `palettes-for-claude-code`. If you installed it under that name, run `claude plugin uninstall palettes-for-claude-code`, install `claudetint` as above and pick your palette again.

The mod stores only the names of the palettes you pick, per project and per session.

## Credits and licence

The way a choice is kept per project and per session comes from Anthropic's [`theme-examples`](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/theme-examples) (Apache-2.0), see `NOTICE`. The palette names and colours belong to their original projects (Rosé Pine, Gruvbox, Tokyo Night, Nord, Catppuccin, Kanagawa, Solarized, Ayu, Everforest, Flexoki, Monokai). Muted text and dark surfaces were adjusted so the app paints every variant with enough contrast. Licensed under Apache-2.0, see `LICENSE`.
