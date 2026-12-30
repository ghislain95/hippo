import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryFill, type CategoryFill } from '@/ui/colour';
import type { IconName } from '@/ui/Icon';

import type { Aisle } from './aisles';

type PaletteName = (typeof CATEGORY_PALETTE)[number]['name'];

/** The sign of each aisle, and its colour of the palette: one of each for each (bare-screens design D4). */
const LOOKS: Record<Aisle, { icon: IconName; colour: PaletteName }> = {
  produce: { icon: 'leaf', colour: 'Vert' },
  bakery: { icon: 'birthday.cake', colour: 'Ocre' },
  dairy: { icon: 'mug', colour: 'Violet' },
  meat: { icon: 'fish', colour: 'Corail' },
  grocery: { icon: 'cabinet', colour: 'Orange' },
  frozen: { icon: 'snowflake', colour: 'Bleu canard' },
  drinks: { icon: 'wineglass', colour: 'Orchidée' },
  household: { icon: 'house', colour: 'Bleu' },
  other: { icon: 'shippingbox', colour: 'Ardoise' },
};

export type AisleLook = Pick<CategoryFill, 'fill' | 'on'> & { icon: IconName };

/** How the plate before the title of an aisle is drawn, the same in both themes. */
export function aisleLook(aisle: Aisle): AisleLook {
  const { icon, colour } = LOOKS[aisle];
  const { fill, on } = categoryFill(CATEGORY_PALETTE.find(({ name }) => name === colour)?.stored);
  return { icon, fill, on };
}
