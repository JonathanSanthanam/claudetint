import type { Palette } from './palettes'

/**
 * The accent colours of macOS (System Settings → Appearance → Accent colour), as Apple's system colours for light and
 * dark windows, by the number `defaults read -g AppleAccentColor` prints. With no number the Mac is on Multicolour,
 * whose accent is blue.
 */
export type Accent = { name: string; light: string; dark: string }

export const ACCENTS: Readonly<Record<string, Accent>> = {
  '-1': { name: 'Graphite', light: '#8e8e93', dark: '#98989d' },
  '0': { name: 'Red', light: '#ff3b30', dark: '#ff453a' },
  '1': { name: 'Orange', light: '#ff9500', dark: '#ff9f0a' },
  '2': { name: 'Yellow', light: '#ffcc00', dark: '#ffd60a' },
  '3': { name: 'Green', light: '#34c759', dark: '#30d158' },
  '4': { name: 'Blue', light: '#007aff', dark: '#0a84ff' },
  '5': { name: 'Purple', light: '#af52de', dark: '#bf5af2' },
  '6': { name: 'Pink', light: '#ff2d55', dark: '#ff375f' },
}

export const MULTICOLOUR: Accent = { name: 'Multicolour', light: '#007aff', dark: '#0a84ff' }

export const MAC_ID = 'mac'

/** The accent a `defaults read -g AppleAccentColor` answer names: its number, or Multicolour where the key is unset. */
export function accentOf(exitCode: number, stdout: string): Accent {
  return exitCode === 0 ? (ACCENTS[stdout.trim()] ?? MULTICOLOUR) : MULTICOLOUR
}

/**
 * The palette of the Mac itself: Apple's greys for windows and text, the person's accent colour for links, buttons and
 * highlights. Every accent paints as it is, yellow on white included (checked against the colour helper on 2026-12-20).
 */
export function macPalette(accent: Accent): Palette {
  return {
    id: MAC_ID,
    title: `Your Mac (${accent.name})`,
    light: {
      bg: '#f5f5f7',
      card: '#ffffff',
      tile: '#ececee',
      ink: '#1d1d1f',
      ink2: '#6e6e73',
      sage: accent.light,
      warm: '#b25000',
    },
    dark: {
      bg: '#1e1e1e',
      card: '#2c2c2e',
      tile: '#3a3a3c',
      ink: '#f5f5f7',
      ink2: '#a1a1a6',
      sage: accent.dark,
      warm: '#ffb340',
    },
  }
}
