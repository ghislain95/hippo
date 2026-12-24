import type { IconName } from './Icon';

/** The icon of what keeps a screen from showing its content: the same cause, the same icon. */
export const stateIcons = {
  /** The server does not answer, whatever the screen calls it. */
  noAnswer: 'icloud.slash',
  /** The access is refused: the token of the app is not the server's. */
  tokenRefused: 'key',
  /** It answered an error, or the copy cannot be read. */
  failed: 'exclamationmark.triangle',
  /** What the screen was opened on is no longer there. */
  gone: 'questionmark.circle',
} as const satisfies Record<string, IconName>;
