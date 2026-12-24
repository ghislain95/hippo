// The symbol and the colour of a topic, by its key in the catalogue (news-sources design D11).
// Decorative: its name is always written beside it. Pure.
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import type { IconName } from '@/ui/Icon';

type Swatch = (typeof CATEGORY_PALETTE)[number]['name'];
export type Look = { symbol: IconName; colour: string };

const look = (symbol: IconName, name: Swatch): Look => ({
  symbol,
  colour: CATEGORY_PALETTE.find((swatch) => swatch.name === name)?.stored ?? '',
});

const LOOKS: ReadonlyMap<string, Look> = new Map([
  ['java', look('cup.and.saucer', 'Orange')],
  ['ai', look('cpu', 'Violet')],
  ['infra', look('server.rack', 'Bleu canard')],
  ['databases', look('cylinder.split.1x2', 'Bleu')],
  ['companies', look('building.2', 'Ocre')],
  ['finance', look('chart.line.uptrend.xyaxis', 'Vert')],
  ['security', look('lock.shield', 'Corail')],
  ['linux', look('terminal', 'Ocre')],
  ['web', look('chevron.left.forwardslash.chevron.right', 'Bleu')],
  ['apple', look('iphone', 'Ardoise')],
  ['space', look('moon.stars', 'Violet')],
  ['energy', look('bolt', 'Vert')],
  ['games', look('gamecontroller', 'Orchidée')],
  ['movies', look('film', 'Corail')],
  ['cars', look('car', 'Bleu canard')],
  ['garden', look('leaf', 'Vert')],
]);

/** The one of a topic the user created, and of a key a newer server added. */
const OWN = look('text.magnifyingglass', 'Ardoise');

export const GENERAL_LOOK = look('newspaper', 'Ardoise');

export const lookOf = (key: string | null): Look => LOOKS.get(key ?? '') ?? OWN;
