// What to write for what the user does to a passage (RG-164). Pure.
import type { Passage } from '@/features/offline/passages';
import { cleanTitle, trimSpaces } from '@/features/offline/titleText';

import {
  mineRow,
  type HippoPassage,
  type LiftableRow,
  type PassageRow,
  type PassageValues,
} from './passageRows';

/** As many characters at most, as the server counts them. */
export const MAX_PASSAGE_LENGTH = 10_000;
export const MAX_QUANTITY_LENGTH = 200;

type Written = Pick<PassageRow, 'ingredient' | 'hippo' | 'changed' | 'mine' | 'text' | 'quantity'>;

/** The words as they are kept: a name and a quantity on one line, a text with its line breaks. */
export function cleanValues(
  { text, quantity }: PassageValues,
  ofIngredient: boolean,
): PassageValues {
  return ofIngredient
    ? { text: cleanTitle(text), quantity: cleanTitle(quantity ?? '') || null }
    : { text: trimSpaces(text), quantity: null };
}

const isSameRecord = (one: Passage | null, other: Passage | null) =>
  one?.id === other?.id && one?.text === other?.text && one?.quantity === other?.quantity;

/**
 * The line as it is now, for words written on it as it was `opened`: what another iPhone wrote there meanwhile
 * keeps its record, and these words take one of their own (`passages.ts`: the last one is shown, the other is
 * read under « Noté par toi »).
 */
export function besideOthers(now: PassageRow, opened: PassageRow, newId: string): PassageRow {
  if (now.mine !== null) {
    return isSameRecord(now.mine, opened.mine) ? now : { ...now, mine: { ...now.mine, id: newId } };
  }
  return isSameRecord(now.changed, opened.changed) ? now : { ...now, changed: null };
}

const recordOf = ({ path, analyzedAt, text, quantity }: HippoPassage) => ({
  analyzed_at: analyzedAt,
  path,
  hippo_text: text,
  hippo_quantity: quantity,
});

/**
 * What to write for these words: the record that keeps them, one a passage whatever it is changed; the id of
 * the one to take away when they are those of Hippo; null for nothing, when the passage says them already.
 */
export function passageWriteOf(
  row: Written,
  words: PassageValues,
  newId: string,
): { passage: Passage } | { removed: string } | null {
  const ofIngredient = row.ingredient !== null;
  const wanted = cleanValues(words, ofIngredient);
  const says = (values: PassageValues) => {
    const { text, quantity } = cleanValues(values, ofIngredient);
    return text === wanted.text && quantity === wanted.quantity;
  };
  if (says(row)) {
    return null;
  }
  if (row.mine !== null) {
    return { passage: { ...row.mine, ...wanted } };
  }
  if (row.hippo === null) {
    return null;
  }
  if (says(row.hippo)) {
    return row.changed === null ? null : { removed: row.changed.id };
  }
  return {
    passage: {
      ...(row.changed ?? { id: newId, change: 'changed', ...recordOf(row.hippo) }),
      ...wanted,
    },
  };
}

/**
 * What the user is about to write beside a passage: nothing yet, under the name it will have. What is added
 * after an added one comes after the same passage of Hippo; null beside what is not a passage.
 */
export function draftOf(
  { hippo, mine, id }: PassageRow,
  change: 'annotated' | 'added',
  newId: string,
): LiftableRow | null {
  const beside = hippo !== null ? recordOf(hippo) : mine;
  if (beside === null) {
    return null;
  }
  const { analyzed_at, path, hippo_text, hippo_quantity } = beside;
  return mineRow(
    { id: newId, change, analyzed_at, path, hippo_text, hippo_quantity, text: '', quantity: null },
    { kind: change === 'added' ? 'passage' : 'annotation', near: id },
  );
}

export const removalOf = (hippo: HippoPassage, newId: string): Passage => ({
  id: newId,
  change: 'removed',
  ...recordOf(hippo),
  text: null,
  quantity: null,
});
