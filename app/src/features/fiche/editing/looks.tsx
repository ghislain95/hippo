import { ThemedText } from '@/ui/ThemedText';

import { FicheText } from '../templates/FicheText';
import { readValues, type LiftableRow, type PassageValues } from './passageRows';
import type { PassageLook } from './passagesContext';

/** A text the user wrote on its own, as it is written: an annotation has no mark. */
const asWritten = ({ text }: PassageValues) => <ThemedText selectable>{text}</ThemedText>;
const asFiche = ({ text }: PassageValues) => <FicheText text={text} />;
const asIngredient = ({ text, quantity }: PassageValues) => (
  <ThemedText selectable>
    {quantity === null ? null : <ThemedText weight="semibold">{`${quantity} `}</ThemedText>}
    {text}
  </ThemedText>
);

const lookOf = (draw: PassageLook['draw'], read: PassageLook['read']): PassageLook => ({
  draw,
  drawAdded: draw,
  read,
  size: 'body',
  about: null,
  writtenFor: null,
  hippoFor: null,
});

export const noteLook = lookOf(asWritten, ({ text }) => text);
const proseLook = lookOf(asFiche, readValues);
const ingredientLook = lookOf(asIngredient, readValues);

/** How a line of « Noté par toi » is drawn. */
export const leftLookOf = ({ mine, ingredient }: LiftableRow): PassageLook =>
  mine?.change === 'annotated' ? noteLook : ingredient === null ? proseLook : ingredientLook;

/** How what is added after a passage is drawn, until the fiche draws it. */
export const addedLookOf = (look: PassageLook, ofIngredient: boolean): PassageLook => ({
  ...look,
  draw: look.drawAdded,
  read: readValues,
  about: null,
  writtenFor: ofIngredient ? look.writtenFor : null,
  hippoFor: null,
});
