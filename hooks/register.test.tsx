import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Plugin } from 'claude-code/testing'

import { PALETTES, paletteFault } from './palettes'

// Each `on` hook in the test plays the engine's part: a call on `$` receives `{ value }`.
type Seen = { theme: Record<string, unknown>[]; clears: number; accent: string | undefined }

// `accent` is what `defaults read -g AppleAccentColor` prints (2 is yellow); null is a host that is not a Mac.
// `placed` is what `$.ui.place` answers: drawn now, `later` (the row stands for a window yet to attach, as in a new
// session whose first message is the command), or `never` (no row stands at all).
type Placing = 'now' | 'later' | 'never'

function engine(
  on: On,
  { placeFails = false, accent = '2', placed = 'now' }: { placeFails?: boolean; accent?: string | null; placed?: Placing } = {},
): Seen {
  const seen: Seen = { theme: [], clears: 0, accent: accent ?? undefined }

  mock.store(on)
  mock.clock(on)
  mock.env(on, {})
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.place', () => {
    if (placeFails) throw new Error('the card cannot be placed')
    if (placed === 'later') return { value: { isPlaced: false, requestId: 'card', reason: 'no surface attached yet' } }
    if (placed === 'never') return { value: { isPlaced: false, reason: 'no conversation' } }

    return { value: { isPlaced: true, requestId: 'card' } }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('session.root', () => ({ value: '/project' }))
  on('session.cwd', () => ({ value: '/project' }))
  on('session.repo', () => ({ value: null }))
  on('session.id', () => ({ value: 'test-session' }))
  on('session.version', () => ({ value: { version: '2.1.999' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', (_, e) => {
    seen.theme.push(e as Record<string, unknown>)

    return { value: { isDrawn: true, requestId: `theme-${seen.theme.length}` } }
  })
  on('theme.clear', () => {
    seen.clears += 1

    return { value: { isDrawn: false, reason: 'removed' } }
  })
  on('process.run', (_, e) => {
    if (e.argv[0] !== 'defaults' || seen.accent === undefined) throw new Error('spawn defaults ENOENT')

    return { value: { exitCode: 0, stdout: `${seen.accent}\n`, stderr: '' } } as never
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))

  return seen
}

const START = { cwd: '/project', surface: 'desktop', isInteractive: true } as const

async function run($: Engine, command: string, args: string): Promise<string> {
  const answer = await $.command.run({
    command,
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

  return String(answer.text ?? '')
}

const tint = ($: Engine, args: string): Promise<string> => run($, 'tint', args)

// Another plugin that sets themes as Anthropic's theme-examples does. `/backdrop lagoon` is an animated scene made for
// light windows, `ground` a still colour, `plain` a still colour alone, `theirs` colours of its own, `clear` takes its
// theme away.
const BACKDROPS: Plugin = {
  name: 'theme-examples',
  register(on) {
    on('session.start', async ($, e, next) => {
      await $.command.register({ name: 'backdrop', description: 'Sets a theme as another plugin would.' })

      return next(e)
    })
    on('command.run', { command: 'backdrop' }, async ($, e) => {
      if (e.args === 'clear') {
        await $.theme.clear()
      } else if (e.args === 'lagoon') {
        await $.theme.set({
          backdrop: { scene: 'honu-lagoon', glass: { blur: 14, opacity: 0.55 } },
          overrideColorScheme: 'light',
        })
      } else if (e.args === 'ground') {
        await $.theme.set({ backdrop: { color: '#b98a5a' }, overrideColorScheme: 'light' })
      } else if (e.args === 'plain') {
        await $.theme.set({ backdrop: { color: '#b98a5a' } })
      } else {
        await $.theme.set({ colors: { 'surface-0': '#000000' } } as never)
      }

      return { text: 'done' }
    })
  },
}

const WITH_BACKDROPS = { plugins: [BACKDROPS] }

const backdrop = ($: Engine, args: string): Promise<string> => run($, 'backdrop', args)

test('the card lists the 11 palettes and the Mac\'s own', async ($, on) => {
  engine(on)
  await $.session.start(START)

  expect(await tint($, '')).toBe('Pick one on the card.')

  const ui = await $.ui.mount({
    plugin: 'claudetint',
    component: 'Placed',
    requestId: 'tint-card',
    surface: 'desktop',
    props: { id: 'tint-card', plugin: 'claudetint' },
  })

  for (const palette of PALETTES) {
    expect(await ui.find({ type: 'Text', text: palette.title }), palette.title).toBeDefined()
  }
  expect(await ui.find({ type: 'Text', text: 'Your Mac (Yellow)' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'apply-nord' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /theme-examples/ })).toBeDefined()
  await ui.unmount()
})

// The props the engine hands the band above the prompt, as a desktop window would.
const BAND = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 40,
  bodyColumns: 100,
  scroll: { offset: 0, bodyRows: 40 },
  view: {},
}

// What a mounted site is asked here: whether it shows a text, then to go.
type Shown = { find(query: { type: 'Text'; text: string }): Promise<unknown>; unmount(): Promise<void> }

// Mounts the card where the transcript draws it and the band above the prompt: says whether each shows the palettes.
async function cardsShown($: Engine): Promise<{ placed: boolean; band: boolean }> {
  const shows = async (ui: Shown): Promise<boolean> => {
    const found = (await ui.find({ type: 'Text', text: 'Nord' })) !== undefined

    await ui.unmount()

    return found
  }
  const placed = await shows(
    await $.ui.mount({
      plugin: 'claudetint',
      component: 'Placed',
      requestId: 'tint-card',
      surface: 'desktop',
      props: { id: 'tint-card', plugin: 'claudetint' },
    }),
  )
  const band = await shows(
    await $.ui.mount({ plugin: 'claudetint', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: BAND }),
  )

  return { placed, band }
}

test('/tint as the first message of a new session shows the card once, not twice', async ($, on) => {
  engine(on, { placed: 'later' })
  await $.session.start(START)
  await tint($, '')

  expect(await cardsShown($)).toEqual({ placed: true, band: false })
})

test('with no row to stand in, the card goes above the prompt', async ($, on) => {
  engine(on, { placed: 'never' })
  await $.session.start(START)
  await tint($, '')

  expect((await cardsShown($)).band).toBe(true)
})

test('/tint nord applies the Nord colours and nothing else', async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)

  expect(await tint($, 'nord')).toMatch(/Palette Nord applied to the project/)

  const last = seen.theme.at(-1)
  expect(last?.colors).toBeDefined()
  expect(last?.backdrop).toBeUndefined()
})

test("another plugin's backdrop keeps the palette", WITH_BACKDROPS, async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'nord')

  await backdrop($, 'lagoon')

  const last = seen.theme.at(-1)
  expect(last?.colors).toBeDefined()
  expect(last?.backdrop).toMatchObject({ scene: 'honu-lagoon' })
  expect(last?.overrideColorScheme).toBe('light')
})

test("another plugin's own colours win over the palette", WITH_BACKDROPS, async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'nord')

  await backdrop($, 'theirs')

  expect(seen.theme.at(-1)?.colors).toEqual({ 'surface-0': '#000000' })
})

test('a new palette waits for the owner of a scene, and never wipes it', WITH_BACKDROPS, async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'nord')
  await backdrop($, 'lagoon')
  const before = seen.theme.length
  const nord = seen.theme.at(-1)?.colors

  const said = await tint($, 'gruvbox')

  expect(said).toMatch(/Palette Gruvbox saved for the project/)
  expect(said).toMatch(/only theme-examples can redraw/)
  expect(seen.theme.length).toBe(before)
  expect(seen.clears).toBe(0)

  // The owner sets its scene again (another backdrop, a new session): the new palette goes along.
  await backdrop($, 'lagoon')
  const last = seen.theme.at(-1)
  expect(last?.backdrop).toMatchObject({ scene: 'honu-lagoon' })
  expect(last?.colors).toBeDefined()
  expect(last?.colors).not.toEqual(nord)
})

test('a still ground from another plugin is kept when the palette changes', WITH_BACKDROPS, async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'nord')
  await backdrop($, 'ground')

  await tint($, 'gruvbox')

  const last = seen.theme.at(-1)
  expect(last?.backdrop).toEqual({ color: '#b98a5a' })
  expect(last?.overrideColorScheme).toBe('light')
  expect(last?.colors).toBeDefined()
})

test('the palette stays when another plugin clears its theme', WITH_BACKDROPS, async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'nord')
  await backdrop($, 'lagoon')

  await backdrop($, 'clear')

  const last = seen.theme.at(-1)
  expect(last?.colors).toBeDefined()
  expect(last?.backdrop).toBeUndefined()
})

test('/tint off removes only the palette, never the theme of another plugin', WITH_BACKDROPS, async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'nord')
  await backdrop($, 'plain')

  expect(await tint($, 'off')).toMatch(/Palette removed for the project/)

  expect(seen.clears).toBe(0)
  expect(seen.theme.at(-1)).toEqual({ backdrop: { color: '#b98a5a' } })
})

test("/tint mac paints the Mac's own palette from its accent colour", async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)

  expect(await tint($, 'mac')).toMatch(/Palette Your Mac \(Yellow\) applied to the project/)
  expect(seen.theme.at(-1)?.colors).toBeDefined()
  expect(await tint($, 'list')).toMatch(/mac: Your Mac \(Yellow\)/)
})

test("the Mac's palette follows a new accent colour at the next turn", async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'mac')
  const yellow = seen.theme.at(-1)?.colors

  seen.accent = '5'
  await $.prompt.submit({ text: 'hello', wait: false, origin: { kind: 'composer' } } as never)

  expect(seen.theme.at(-1)?.colors).toBeDefined()
  expect(seen.theme.at(-1)?.colors).not.toEqual(yellow)
})

test('a host that is not a Mac says why it cannot paint the Mac palette', async ($, on) => {
  const seen = engine(on, { accent: null })
  await $.session.start(START)

  expect(await tint($, 'mac')).toMatch(/only when Claude Code runs on a Mac/)
  expect(seen.theme).toHaveLength(0)
  expect(await tint($, 'list')).not.toMatch(/Your Mac/)
})

test('"rose pine session" finds Rosé Pine and applies to the session only', async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)

  const said = await tint($, 'rose pine session')

  expect(said).toMatch(/Rosé Pine/)
  expect(said).toMatch(/this session only/)
  expect(seen.theme.at(-1)?.colors).toBeDefined()
})

test('a wrong name gets a suggestion', async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)

  const said = await tint($, 'nordd')

  expect(said).toMatch(/The nearest is nord/)
  expect(seen.theme).toHaveLength(0)
})

test('the project choice returns to the next session', async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'gruvbox')
  const before = seen.theme.length

  await $.session.start(START)

  expect(seen.theme.length).toBeGreaterThan(before)
  expect(seen.theme.at(-1)?.colors).toBeDefined()
})

// The sentinels below fail when a Claude Code update changes what the mod relies on, even where the mod still copes and
// the person sees nothing: the daily check runs them against the newest release.

test('sentinel: every palette paints on this Claude Code', async () => {
  for (const palette of PALETTES) {
    expect(paletteFault(palette), palette.title).toBeUndefined()
  }
})

test("sentinel: this Claude Code lets the mod hear another plugin's theme and add a palette", WITH_BACKDROPS, async ($, on) => {
  const seen = engine(on)
  await $.session.start(START)
  await tint($, 'nord')

  // The engine checks the call before the test's own hook answers it: a refused shape throws here.
  await backdrop($, 'lagoon')

  const last = seen.theme.at(-1)
  expect(last?.colors).toBeDefined()
  expect(last?.overrideColorScheme).toBe('light')
  expect(last?.backdrop).toMatchObject({ scene: 'honu-lagoon' })
})

test('a command that fails says which Claude Code it ran on and how to update', async ($, on) => {
  engine(on, { placeFails: true })
  await $.session.start(START)

  const said = await tint($, '')

  expect(said).toMatch(/failed on Claude Code 2\.1\.999/)
  expect(said).toMatch(/claude plugin update claudetint/)
})
