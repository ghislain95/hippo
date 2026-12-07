import type { Role } from './highlight';

/** The roles that have a colour, in the order of design D8. */
export const CODE_ROLES = ['keyword', 'string', 'comment', 'number', 'type', 'function'] as const;

type CodeStyle = { color: string; fontWeight?: '600' };

/**
 * The colours of code, by theme and role (design D8), each at least 4.5:1 on the theme's
 * `surface`, the block's background. Outside `tokens.json`, which the share extension reads for
 * its own colours only (as `theme.fonts.mono`). Keywords are semibold.
 */
export const codeColours: Readonly<Record<'light' | 'dark', Readonly<Record<Role, CodeStyle>>>> = {
  light: {
    keyword: { color: '#9B2393', fontWeight: '600' },
    string: { color: '#C41A16' },
    comment: { color: '#5D6C79' },
    number: { color: '#1C00CF' },
    type: { color: '#0B4F79' },
    function: { color: '#326D74' },
  },
  dark: {
    keyword: { color: '#FF7AB2', fontWeight: '600' },
    string: { color: '#FF8170' },
    comment: { color: '#7F8C98' },
    number: { color: '#D9C97C' },
    type: { color: '#5DD8FF' },
    function: { color: '#67B7A4' },
  },
};
