// Claudetint: the session's palette choice. The choice-keeping comes from Anthropic's theme-examples (Apache-2.0), changed: see NOTICE.
/** The theme another plugin set last, while it stands: Claudetint lays its palette over it instead of replacing it. */
export type Standing = {
  /** The plugin that set it. */
  owner: string
  /** What it set, its own colours left out: the attributes of a `$.theme.set`, kept as they came. */
  theme: { [attribute: string]: unknown }
  /**
   * It draws a scene or plays a sound: only its owner's hooks and files serve those, so this mod never sets it again.
   * A new palette then waits for the owner's next set.
   */
  isOwned: boolean
}

export type TintChoice = {
  /** The palette due in this session, by its own choice or the project's; absent, none. */
  palette?: string
  /** Whose choice it is: the session's stays at every later start; the project's follows the project. */
  scope?: 'session' | 'project'
  /** A palette on trial, until it is applied or the trial ends. */
  preview?: string
  /** The palette on screen as far as this mod knows: the last one it painted or laid over another plugin's theme. */
  shown?: string
  /** Another plugin's theme on screen, if any. */
  standing?: Standing
  /** The card sits above the prompt: no row stands in the transcript to draw it. */
  cardInBand?: boolean
  /** The placed card has been closed: whoever draws it passes until the command opens it again. */
  cardAway?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'claudetint': { choice: Shaped<TintChoice> }
  }
}
