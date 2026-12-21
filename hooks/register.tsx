// Claudetint (first published as palettes-for-claude-code): colour palettes for the Claude desktop app that stay on over
// any other plugin's backdrop. The project key (project-key.ts) and the way a choice is kept come from Anthropic's
// theme-examples (Apache-2.0, v0.4.4), changed on 2026-12-20: see NOTICE.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, Timer } from 'claude-code'

import { MAC_ID, accentOf, macPalette } from './mac'
import { PALETTES, colorsOf, paletteFault } from './palettes'
import type { Palette } from './palettes'
import { keyToWrite, keysToClear, keysToRead, projectKeyFor } from './project-key'
import type { KeptKey, KeyEngine } from './project-key'
import type { Standing, TintChoice } from '../types'

const PLUGIN = 'claudetint'
const ISSUES = 'https://github.com/JonathanSanthanam/claudetint/issues'
const CARD = 'tint-card'
// Not `theme` (the engine's own) nor `custom-theme` (Anthropic's theme-examples, which this mod runs beside).
const COMMAND = 'tint'
const PREVIEW_MS = 20_000
const SESSION_PREFIX = 'session:'
const PROJECT_PREFIX = 'project:'
// How many session choices the store keeps: beyond that, the one written longest ago goes.
const SESSIONS_KEPT = 200
const UNSHOWN = 'If you do not see the colours, this window may not draw themes yet.'
let previewEnding: Timer | undefined
// The loader reads this reference: the two names stay written out as strings. A new shape: what an earlier version
// kept in the session reads as absent, and the session follows its stored choice again.
const choice = atom({ plugin: 'claudetint', key: 'choice' } as const, {}, {
  shape: 'tint-1',
})

// The Mac's own palette, made from its accent colour: read at each start and, while it is the palette due, at each turn.
// Undefined before the first read, and where the host is not a Mac.
let mac: Palette | undefined
let isMacRead = false

/** Reads the Mac's accent colour (System Settings → Appearance). A host without `defaults` is not a Mac: no palette. */
async function readMac($: EngineInterface): Promise<void> {
  try {
    const { exitCode, stdout } = await $.process.run(['defaults', 'read', '-g', 'AppleAccentColor'], { timeoutMs: 5000 })

    mac = macPalette(accentOf(exitCode, stdout))
  } catch {
    mac = undefined
  }

  isMacRead = true
}

/** Reads the accent once, the first time any step needs it. */
async function knowMac($: EngineInterface): Promise<void> {
  if (!isMacRead) {
    await readMac($)
  }
}

/** The palettes the card and the list show: the Mac's first, where there is one. */
function allPalettes(): readonly Palette[] {
  return mac === undefined ? PALETTES : [mac, ...PALETTES]
}

function paletteOf(id: string | undefined): Palette | undefined {
  return id === MAC_ID ? mac : PALETTES.find(palette => palette.id === id)
}

/** A name this mod may have stored: the Mac's palette counts before its accent has been read. */
function isPaletteId(id: unknown): id is string {
  return id === MAC_ID || PALETTES.some(palette => palette.id === id)
}

/** The words of an error. */
function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** A typed name, a title and an id all become a key: lower case, every other character a hyphen. */
function keyOf(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const MAC_WORDS = ['mac', 'macos', 'your-mac', 'my-mac', 'system', 'accent']

/**
 * The palette the person named: "rosepine", "rose pine", "Rosé Pine" and "tokyo night" all work; "mac" is the Mac's own,
 * answered by its id even on a host that is not a Mac, so the command can say why it cannot be applied.
 */
function paletteNamed(text: string): Palette | string | undefined {
  const key = keyOf(text)
  const joined = key.replace(/-/g, '')

  if (MAC_WORDS.includes(key)) {
    return mac ?? MAC_ID
  }

  return PALETTES.find(palette => palette.id === joined || keyOf(palette.title) === key)
}

/** How many one-letter edits turn one word into the other. */
function editsBetween(from: string, to: string): number {
  let row = Array.from({ length: to.length + 1 }, (_, column) => column)

  for (let line = 1; line <= from.length; line += 1) {
    const next = [line]

    for (let column = 1; column <= to.length; column += 1) {
      const swap = (row[column - 1] ?? 0) + (from[line - 1] === to[column - 1] ? 0 : 1)

      next.push(Math.min(swap, (row[column] ?? 0) + 1, (next[column - 1] ?? 0) + 1))
    }

    row = next
  }

  return row[to.length] ?? 0
}

/** The palette name nearest to a misspelt one, or none. */
function nearestName(text: string): string | undefined {
  const key = keyOf(text).replace(/-/g, '')

  if (key === '') return undefined

  const nearest = allPalettes().map(palette => ({ name: palette.id, edits: editsBetween(key, palette.id) })).sort(
    (one, other) => one.edits - other.edits,
  )[0]

  if (nearest !== undefined && nearest.edits <= Math.max(2, Math.floor(key.length / 3))) {
    return nearest.name
  }

  return allPalettes().find(palette => palette.id.startsWith(key))?.id
}

const BACKDROPS_NOTE =
  "Animated backdrops come from Anthropic's theme-examples plugin (/custom-theme): Claudetint keeps the palette on over them."

/** The full list, by the name to type. */
function paletteList(): string {
  return [
    `Palettes (${allPalettes().length}):`,
    ...allPalettes().map(palette => `  ${palette.id}: ${palette.title}`),
    `/${COMMAND} <name> applies one to the project; add "session" to keep it to this session. /${COMMAND} off removes it.`,
    BACKDROPS_NOTE,
  ].join('\n')
}

/**
 * Whether only its owner can set a theme: where it draws a scene (the owner's `ui.render` hook draws it, and only for a
 * backdrop that plugin set) or plays a sound (the owner's own files).
 */
function isOwnedTheme(theme: ThemeSetArgs): boolean {
  const backdrop = theme.backdrop as { scene?: unknown; id?: unknown } | false | undefined
  const hasScene =
    typeof backdrop === 'object' && backdrop !== null && (typeof backdrop.scene === 'string' || typeof backdrop.id === 'string')

  return hasScene || theme.sound !== undefined
}

/** The palette the session shows: the one on trial, else the one due. */
function shownPalette(now: TintChoice): string | undefined {
  return isPaletteId(now.preview) ? now.preview : isPaletteId(now.palette) ? now.palette : undefined
}

/** Sets a theme; an engine without the theme noun draws nothing, and the answer says so. */
async function setTheme($: EngineInterface, theme: ThemeSetArgs): Promise<boolean> {
  try {
    return (await $.theme.set(theme)).isDrawn
  } catch (error) {
    if (error instanceof TypeError) return false
    throw error
  }
}

/** Clears the theme. IT CLEARS ANY PLUGIN'S THEME: called only where the one on screen is this mod's own. */
async function clearTheme($: EngineInterface): Promise<void> {
  try {
    await $.theme.clear()
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
  }
}

/** What became of a palette sent to the window: painted, or held until another plugin's theme is set again. */
type Painted = { owner: undefined; isDrawn: boolean } | { owner: string }

/**
 * THE ONLY WAY this mod changes the window. It lays the palette over the other plugin's theme that stands, or removes
 * it from that theme, and never clears what another plugin set. Where that theme is one only its owner can set again,
 * nothing changes on screen: the palette joins it at the owner's next set, which passes through the `theme.set` hook.
 */
async function paint($: EngineInterface, id: string | undefined): Promise<Painted> {
  const now = await read($, choice)
  const standing = now.standing
  const palette = paletteOf(id)

  if (standing?.isOwned === true) {
    return { owner: standing.owner }
  }

  let isDrawn = true

  if (palette !== undefined) {
    isDrawn = await setTheme($, { ...(standing?.theme as ThemeSetArgs | undefined), colors: colorsOf(palette) })
  } else if (now.shown !== undefined) {
    // Only a palette of this mod's own is taken away: with none on screen there is nothing to remove.
    await (standing === undefined ? clearTheme($) : setTheme($, standing.theme as ThemeSetArgs))
  }

  await update($, choice, (was): TintChoice => ({ ...was, shown: palette?.id }))

  return { owner: undefined, isDrawn }
}

// The key made for a root is kept beside that root and made again only when the root has moved. A reload starts it over.
let keptProjectKey: KeptKey | null = null
// The end last told to the log: told again only when it changes, so a turn's start adds no line.
let toldKeyStep: string | undefined

/** Says which end of the steps gave the project's key: TO THE DEBUG LOG ALONE (without the option it reaches the transcript). */
async function tellKeyStep($: EngineInterface, step: string): Promise<void> {
  if (step === toldKeyStep) {
    return
  }

  toldKeyStep = step

  try {
    await $.ui.log(`the project's key came by ${step}`, { to: 'debug' })
  } catch {
    // An engine without that call, or one that refuses it: nothing more to tell.
  }
}

/** The engine's four calls as the key's maker asks them. */
function keyEngineOf($: EngineInterface): KeyEngine {
  return {
    root: () => $.session.root(),
    cwd: () => $.session.cwd(),
    repo: async () => (await $.session.repo())?.root ?? null,
    stat: async path => {
      const { kind, realPath } = await $.fs.stat(path, { resolve: true })
      const told = kind === 'dir' ? 'directory' : kind

      return realPath === undefined ? { kind: told } : { kind: told, realPath }
    },
  }
}

type ProjectKeys = { read: string[]; write: string; clear: string[] }

/** One choice per project: a session in a linked git worktree shares the key of the matching folder in the main tree. */
async function projectKeys($: EngineInterface): Promise<ProjectKeys> {
  try {
    const found = await projectKeyFor(keyEngineOf($), PROJECT_PREFIX, keptProjectKey)

    keptProjectKey = found.kept
    await tellKeyStep($, found.answer.step)

    return { read: keysToRead(found.answer), write: keyToWrite(found.answer), clear: keysToClear(found.answer) }
  } catch {
    const today = `${PROJECT_PREFIX}${await $.session.root()}`

    await tellKeyStep($, 'fault')

    return { read: [today], write: today, clear: [today] }
  }
}

/** An id an engine may not offer: a fault counts as no answer. */
async function orNothing(ask: () => Promise<string | undefined>): Promise<string | undefined> {
  try {
    return await ask()
  } catch {
    return undefined
  }
}

/** The key a session's own choice is stored under: one per row of the desktop app, else one per Claude Code session. */
async function sessionKey($: EngineInterface): Promise<string | undefined> {
  const id =
    (await orNothing(() => $.env.get('CLAUDE_CODE_HOST_SESSION_ID'))) || (await orNothing(() => $.session.id()))

  return id === undefined || id === '' ? undefined : `${SESSION_PREFIX}${id}`
}

/**
 * A stored choice as a palette: its id; null where the choice was none; undefined where nothing usable is stored.
 * Earlier versions stored `{ theme, palette }` or `{ backdrop, palette }`: their palette is read, their backdrop left.
 */
function paletteFromStored(stored: unknown): string | null | undefined {
  if (typeof stored !== 'object' || stored === null || !('palette' in stored || 'theme' in stored || 'backdrop' in stored)) {
    return undefined
  }

  const palette = (stored as { palette?: unknown }).palette

  return isPaletteId(palette) ? palette : null
}

/** The session's own choice, if it made one. */
async function sessionChoice($: EngineInterface, key: string): Promise<string | null | undefined> {
  return paletteFromStored(await $.store.get(key))
}

/**
 * Saves a session's choice. The key is deleted first, so the store's order is that of the latest writes and the cap
 * drops the session that chose longest ago. If the second write fails, what was there is put back.
 */
async function keepForSession($: EngineInterface, key: string, palette: string | undefined): Promise<void> {
  const stood = await $.store.get(key)

  await $.store.delete(key)

  try {
    await $.store.set(key, { palette: palette ?? null })
  } catch (error) {
    if (stood !== undefined) {
      try {
        await $.store.set(key, stood)
      } catch {
        // The first error is the one to report.
      }
    }

    throw error
  }

  try {
    const keys = (await $.store.keys()).filter(name => name.startsWith(SESSION_PREFIX))

    for (const oldest of keys.slice(0, Math.max(0, keys.length - SESSIONS_KEPT))) {
      await $.store.delete(oldest)
    }
  } catch {
    // The next choice tries again.
  }
}

/** The project's saved palette. The first key that has one wins. */
async function projectChoice($: EngineInterface): Promise<string | undefined> {
  for (const key of (await projectKeys($)).read) {
    const palette = paletteFromStored(await $.store.get(key))

    if (typeof palette === 'string') {
      return palette
    }
  }

  return undefined
}

/**
 * The palette due now, read from the store when this session has not followed its choice yet: another plugin's start
 * can set its theme before this mod's own start has run.
 */
async function duePalette($: EngineInterface): Promise<string | undefined> {
  await knowMac($)

  const now = await read($, choice)

  if (now.scope !== undefined || now.preview !== undefined) {
    return shownPalette(now)
  }

  const key = await sessionKey($)
  const kept = key === undefined ? undefined : await sessionChoice($, key)

  return kept !== undefined ? (kept ?? undefined) : projectChoice($)
}

/**
 * Brings the session's choice up to date: at start-up and at the start of every turn, so a session left open while
 * another changed the project picks up the change. A session with a choice of its own keeps it.
 */
async function followChoice($: EngineInterface): Promise<void> {
  const now = await read($, choice)

  if (now.preview !== undefined) {
    return
  }

  const key = await sessionKey($)
  const kept = key === undefined ? undefined : await sessionChoice($, key)

  if (now.scope === 'session') {
    if (key !== undefined && kept === undefined) {
      await keepForSession($, key, now.palette)
    }

    return
  }

  const palette = kept !== undefined ? (kept ?? undefined) : await projectChoice($)
  const scope = kept !== undefined ? 'session' : 'project'

  await update($, choice, (was): TintChoice => ({ ...was, palette, scope }))
}

/** Shows the palette due where it is not on screen yet; `always` sets it again even so, as at a start. */
async function showDue($: EngineInterface, always: boolean): Promise<void> {
  const now = await read($, choice)
  const due = shownPalette(now)

  if (!always && due === now.shown) {
    return
  }

  await paint($, due)
}

/**
 * Runs a step that must never cost the person their start-up, their prompt or another plugin's theme: its error goes
 * into a dim line of the transcript, which does not reach the model.
 */
async function quietly($: EngineInterface, step: () => Promise<void>): Promise<void> {
  try {
    await step()
  } catch (error) {
    try {
      await $.ui.log(`a background step failed, the window stays as it is (${reasonOf(error)})`)
    } catch {
      // An engine without this call: nothing more to tell.
    }
  }
}

/**
 * What a command says when its hook failed on this engine: why, which Claude Code it ran on, and where to go next. A
 * failure here is most often a Claude Code update that changed the calls the mod makes.
 */
async function failedText($: EngineInterface, command: string, why: string | undefined): Promise<string> {
  let version = ''

  try {
    version = ` ${(await $.session.version()).version}`
  } catch {
    // An engine without this call: the version stays unsaid.
  }

  return (
    `/${command} failed on Claude Code${version}${why === undefined ? '' : ` (${why})`}. ` +
    `Update the mod with \`claude plugin update ${PLUGIN}\`, or report it at ${ISSUES}.`
  )
}

/** When a palette that waits shows, and why it waits. */
function heldNote(owner: string): string {
  return `It appears when ${owner} next sets a backdrop, or in a new session: only ${owner} can redraw the backdrop on screen.`
}

/** What became of a choice: the error in one sentence, or how it shows. */
type Picked = { fault: string } | { fault: undefined; painted: Painted }

/**
 * Applies the person's choice to this session and, with `forProject`, to every later session of the project: shown first,
 * then saved. If the save fails, the window goes back to what it showed, so what is seen and what is said agree.
 */
async function apply($: EngineInterface, id: string | undefined, forProject: boolean): Promise<Picked> {
  if (id === MAC_ID) {
    await readMac($)

    if (mac === undefined) {
      return { fault: "Your Mac's accent colour can be read only when Claude Code runs on a Mac." }
    }
  }

  const palette = paletteOf(id)
  const problem = palette === undefined ? undefined : paletteFault(palette)

  if (palette !== undefined && problem !== undefined) {
    return { fault: `${palette.title} cannot be painted: ${problem}` }
  }

  const before = await read($, choice)

  try {
    previewEnding?.cancel()
    previewEnding = undefined

    const painted = await paint($, id)

    try {
      const own = await sessionKey($)

      if (own !== undefined) {
        await (forProject ? $.store.delete(own) : keepForSession($, own, id))
      }

      if (forProject) {
        const keys = await projectKeys($)

        if (id === undefined) {
          for (const key of keys.clear) {
            await $.store.delete(key)
          }
        } else {
          await $.store.set(keys.write, { palette: id })
        }
      }

      await update($, choice, (was): TintChoice => ({
        ...was,
        palette: id,
        preview: undefined,
        scope: forProject ? 'project' : 'session',
      }))
    } catch (error) {
      try {
        await paint($, before.shown)
      } catch {
        // The first error is the one to report.
      }

      throw error
    }

    return { fault: undefined, painted }
  } catch (error) {
    return {
      fault:
        palette === undefined
          ? `The palette cannot be removed: ${reasonOf(error)}`
          : `${palette.title} cannot be applied: ${reasonOf(error)}`,
    }
  }
}

/** The answer to a choice that was carried out. */
function pickedText(id: string | undefined, forProject: boolean, painted: Painted): string {
  const palette = paletteOf(id)
  const where = forProject
    ? "the project. The project's other open sessions pick it up on their next turn."
    : 'this session only.'
  if (painted.owner !== undefined) {
    const saved = forProject ? 'the project' : 'this session only'

    return palette === undefined
      ? `Palette removed for ${saved}. ${heldNote(painted.owner).replace('It appears', 'The change appears')}`
      : `Palette ${palette.title} saved for ${saved}. ${heldNote(painted.owner)}`
  }

  const said = palette === undefined ? `Palette removed for ${where}` : `Palette ${palette.title} applied to ${where}`

  return painted.isDrawn ? said : `${said} ${UNSHOWN}`
}

/** Ends a trial, if it was not applied in the meantime: back to the palette due. */
async function endPreview($: EngineInterface, id: string): Promise<void> {
  previewEnding = undefined

  const later = await read($, choice)

  if (later.preview === id) {
    await update($, choice, (was): TintChoice => ({ ...was, preview: undefined }))
    await paint($, paletteOf(later.palette)?.id)
  }
}

/** Tries a palette for twenty seconds, saving nothing. */
async function tryOut($: EngineInterface, palette: Palette): Promise<void> {
  let painted: Painted

  try {
    painted = await paint($, palette.id)
  } catch (error) {
    void $.ui.toast(`${palette.title} cannot be shown: ${reasonOf(error)}`)

    return
  }

  if (painted.owner !== undefined) {
    void $.ui.toast(`${palette.title} cannot be tried over this backdrop: only ${painted.owner} can redraw it.`)

    return
  }

  await update($, choice, (was): TintChoice => ({ ...was, preview: palette.id }))
  previewEnding?.cancel()
  previewEnding = $.clock.after(PREVIEW_MS, () => void quietly($, () => endPreview($, palette.id)))

  if (!painted.isDrawn) {
    void $.ui.toast(UNSHOWN)
  }
}

type CardElements = Pick<ReturnType<EngineInterface['ui']['resolve']>, 'Box' | 'Text' | 'Button'>

/** Closes the card, placed or above the prompt, until the command opens it again. */
async function putCardAway($: EngineInterface): Promise<void> {
  await update($, choice, (was): TintChoice => ({ ...was, cardInBand: false, cardAway: true }))
}

/** A choice on the card: applied, and the card closes like a menu. If it cannot be done, it says so and the card stays. */
async function pick($: EngineInterface, id: string | undefined, forProject: boolean): Promise<void> {
  const picked = await apply($, id, forProject)

  if (picked.fault !== undefined) {
    void $.ui.toast(picked.fault)

    return
  }

  if (picked.painted.owner !== undefined) {
    void $.ui.toast(`Saved. ${heldNote(picked.painted.owner)}`)
  } else if (!picked.painted.isDrawn) {
    void $.ui.toast(UNSHOWN)
  }

  await putCardAway($)
}

/** The three buttons of a palette: apply to the project, this session only, try. */
function buttons($: EngineInterface, { Box, Button }: CardElements, now: TintChoice, palette: Palette) {
  const isApplied = now.palette === palette.id
  const applyWord = isApplied && now.scope !== 'session' ? 'Applied' : 'Apply'
  const sessionWord = isApplied && now.scope === 'session' ? '✓ This session' : 'This session only'
  const previewWord = now.preview === palette.id ? 'Trying' : 'Try'

  return (
    <Box flexDirection="row" gap={1}>
      <Button key={`apply-${palette.id}`} label={applyWord} onPress={() => pick($, palette.id, true)}>
        {applyWord}
      </Button>
      <Button key={`session-${palette.id}`} label={sessionWord} onPress={() => pick($, palette.id, false)}>
        {sessionWord}
      </Button>
      <Button key={`preview-${palette.id}`} label={previewWord} onPress={() => tryOut($, palette)}>
        {previewWord}
      </Button>
    </Box>
  )
}

/** The card: No palette and Close at the top, so it closes without scrolling; then each palette with its two swatches. */
function card($: EngineInterface, elements: CardElements, now: TintChoice) {
  const { Box, Text, Button } = elements

  return (
    <Box flexDirection="column" borderStyle="round" paddingX={1} gap="md">
      <Box flexDirection="row" gap={1}>
        <Text bold>Claudetint</Text>
        <Button key="off" label="No palette" onPress={() => pick($, undefined, true)}>
          No palette
        </Button>
        <Button key="close" label="Close" role="dismiss" autoFocus onPress={() => putCardAway($)}>
          Close
        </Button>
      </Box>
      <Text dimColor>
        {mac === undefined
          ? "Palettes change the app's colours. The first swatch is light, the second dark."
          : "Palettes change the app's colours. The first swatch is light, the second dark. Your Mac follows the accent colour set in System Settings."}
      </Text>
      {allPalettes().map(palette => {
        const isApplied = now.palette === palette.id

        return (
          <Box key={`palette-${palette.id}`} flexDirection="row" flexWrap="wrap" justifyContent="space-between" columnGap="md" rowGap="xs">
            <Box flexDirection="row" gap={1}>
              <Text bold={isApplied}>
                {isApplied ? '✓ ' : ''}
                {palette.title}
              </Text>
              <Text backgroundColor={palette.light.bg} color={palette.light.ink}>
                {' Aa '}
              </Text>
              <Text color={palette.light.sage}>●</Text>
              <Text backgroundColor={palette.dark.bg} color={palette.dark.ink}>
                {' Aa '}
              </Text>
              <Text color={palette.dark.sage}>●</Text>
            </Box>
            {buttons($, elements, now, palette)}
          </Box>
        )
      })}
      <Text dimColor>{BACKDROPS_NOTE}</Text>
    </Box>
  )
}

const SESSION_WORDS = ['session']
const PROJECT_WORDS = ['project']
const OFF_WORDS = ['off', 'none', 'no-palette', 'remove']

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // A refused name must not cost the session its palette: carry on without the command.
    try {
      await $.command.register({
        name: COMMAND,
        description: 'Pick a colour palette for the app. Without a name it opens the card with the list.',
      })
    } catch (error) {
      void $.ui.toast(`claudetint: /${COMMAND} is not available (${String(error)})`)
    }

    // A trial left in the state has lost its timer after a reload: drop it.
    if ((await read($, choice)).preview !== undefined) {
      await update($, choice, (was): TintChoice => ({ ...was, preview: undefined }))
    }

    await quietly($, () => readMac($))
    await quietly($, () => followChoice($))
    // Set again at every start: a plugin that reloads takes its theme with it.
    await quietly($, () => showDue($, true))

    return next(e)
  })

  // The start of a turn: an open session picks up the change another one made to the project.
  // Whatever fails above, the prompt goes through: `next` in a catch replays a call already made, or makes the one missed.
  on('prompt.submit', async ($, e, next) => {
    await quietly($, async () => {
      await followChoice($)

      // The Mac's palette follows its accent colour: a change in System Settings shows at the next turn.
      const isMacDue = shownPalette(await read($, choice)) === MAC_ID
      const before = mac?.light.sage

      if (isMacDue) {
        await readMac($)
      }

      await showDue($, isMacDue && mac?.light.sage !== before)
    })

    return next(e)
  }).catch(($, e, next) => next(e))

  // Another plugin's theme (Anthropic's theme-examples, any other): it goes through, with the palette laid over it
  // unless it brings colours of its own, and it is remembered so this mod's own sets keep it.
  on('theme.set', async ($, e, next) => {
    if (next.origin.plugin === PLUGIN) {
      return next(e)
    }

    const due = e.colors === undefined ? paletteOf(await duePalette($)) : undefined
    const answer = await next(due === undefined ? e : { ...e, colors: colorsOf(due) })
    const { colors: _theirs, ...theme } = e
    const standing: Standing = { owner: next.origin.plugin, theme, isOwned: isOwnedTheme(e) }

    await quietly($, async () => {
      await update($, choice, (was): TintChoice => ({ ...was, standing, shown: due?.id }))
    })

    return answer
  }).catch(($, e, next) => next(e))

  // Another plugin took its theme away: the palette stays on by itself.
  on('theme.clear', async ($, e, next) => {
    const answer = await next(e)

    if (next.origin.plugin !== PLUGIN) {
      await quietly($, async () => {
        await update($, choice, (was): TintChoice => ({ ...was, standing: undefined, shown: undefined }))
        await paint($, await duePalette($))
      })
    }

    return answer
  }).catch(($, e, next) => next(e))

  on('command.run', { command: COMMAND }, async ($, e) => {
    const words = e.args.trim().split(/\s+/).filter(word => word !== '')
    const last = words.at(-1)?.toLowerCase() ?? ''
    // The scope word is the last of two or more, and only these: every other word is part of the name.
    const isScoped = words.length > 1 && [...SESSION_WORDS, ...PROJECT_WORDS].includes(last)
    const forProject = !(isScoped && SESSION_WORDS.includes(last))
    const name = (isScoped ? words.slice(0, -1) : words).join(' ')
    const key = keyOf(name)

    if (name === '') {
      const placed = await $.ui.place({ id: CARD })
      // A row with a request id stands in the transcript even while no window draws it yet (a new session whose first
      // message is this command): the window draws it once it attaches, so a band too would show the card twice.
      const isRowStanding = placed.isPlaced || placed.requestId !== undefined

      await update($, choice, (was): TintChoice => ({ ...was, cardInBand: !isRowStanding, cardAway: false }))

      return { text: 'Pick one on the card.' }
    }

    if (key === 'list') {
      return { text: paletteList() }
    }

    const isOff = OFF_WORDS.includes(key)
    const named = isOff ? undefined : paletteNamed(name)
    const id = typeof named === 'string' ? named : named?.id

    if (!isOff && id === undefined) {
      const nearest = nearestName(name)

      return {
        text:
          `No palette is called "${name}". ` +
          (nearest === undefined ? '' : `The nearest is ${nearest}. `) +
          `/${COMMAND} list names them all; "session" as the last word keeps it to this session.`,
      }
    }

    const picked = await apply($, id, forProject)

    if (picked.fault !== undefined) {
      return { text: picked.fault }
    }

    return { text: pickedText(id, forProject, picked.painted) }
  }).catch(async ($, _e, next) => ({ text: await failedText($, COMMAND, next.error?.message) }))

  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    if (e.props.plugin !== PLUGIN || e.props.id !== CARD) {
      return next(e)
    }

    const now = await read($, choice)

    if (now.cardAway === true) {
      return next(e)
    }

    return card($, $.ui.resolve(e), now)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, choice)

    if (now.cardInBand !== true) {
      return next(e)
    }

    return card($, $.ui.resolve(e), now)
  })
}
