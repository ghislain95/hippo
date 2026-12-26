// What the head of a card is drawn with (news-cards design D11), the same in both themes. Pure.
import tokens from '@/ui/theme/tokens.json';

import type { Section } from './navigation';

const { accent, text, textMuted } = tokens.colors.light;

/** What is written on it, and its curves: ivory. */
export const ON_HEAD = tokens.colors.dark.text;

/** How much wider than tall the curves of an event are, on its card as on its line: as in a fiche. */
export const CURVES_RATIO = 5 / 2;

/** The colour of « Actualités », and of the band of the line that leads it: ink. */
export const NEWS_HEAD = text;

/** The colour of the head of a card, by section: teal for « Tu suis », slate for « Ta veille ». */
export const headOf = ({ step, tech }: Section): string =>
  step ? accent : tech ? textMuted : NEWS_HEAD;
