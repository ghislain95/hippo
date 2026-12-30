// The lines of a fiche, those its user removed included (RG-164, fiche-passages design D9). Pure.
import { passageSlots, type Passage, type ShownFiche } from '@/features/offline/passages';

import type { Ingredient } from '../templates/ingredientRuns';
import { plainText } from '../templates/inlineText';
import { templateFor } from '../templates/templateFor';
import { isShown } from '../texts';

/** The words of a passage: the quantity is the one of an ingredient, null without one. */
export type PassageValues = { text: string; quantity: string | null };

/** The passage of Hippo that a line shows. */
export type HippoPassage = PassageValues & { path: string; analyzedAt: string };

/** What is drawn of one passage, or of what its user wrote beside those of Hippo. */
export type PassageRow = PassageValues & {
  /** Read in the fiche, under one of its passages, or under « Noté par toi » once its fiche is gone. */
  kind: 'passage' | 'annotation' | 'left';
  /** Its path, or the id of an added one: the same when a line comes above. */
  key: string;
  /**
   * What it is for the layer: its place, its analysis and the words Hippo wrote there. A fiche that replaces
   * this one never has the same. Of what the user alone wrote, the id of its record, which outlives the fiche.
   * Null for what cannot be lifted.
   */
  id: string | null;
  /** Its rank among the lines read; null once it is removed. */
  entry: number | null;
  /** The whole of an ingredient, as it is shown; the one of Hippo once removed. */
  ingredient: Ingredient | null;
  hippo: HippoPassage | null;
  /** What the user wrote in its place. */
  changed: Passage | null;
  /** What this line is, when the user alone wrote it: added, noted, or gone down. Nothing else keeps it. */
  mine: Passage | null;
  /** What the user noted on it. */
  annotation: LiftableRow | null;
  /** The line it is read by, by its `id`: where VoiceOver goes once it is gone. */
  near: string | null;
  /** The removals to take away for it to be back. */
  removals: readonly string[];
};

export type LiftableRow = PassageRow & { id: string };

export type PassageRows = ReadonlyMap<string, readonly PassageRow[]>;

/** A passage as it is written, without its marks. */
export const readValues = ({ text, quantity }: PassageValues): string =>
  [quantity, plainText(text)].filter((part) => part !== null && part !== '').join(' ');

/** What Hippo had written where the user wrote this; null for what was added, which took no place. */
export const quotedOf = ({
  change,
  hippo_text: text,
  hippo_quantity: quantity,
}: Passage): { change: 'annotated' | 'changed'; text: string } | null =>
  change === 'annotated' || change === 'changed'
    ? { change, text: readValues({ text, quantity }) }
    : null;

const NO_REMOVAL: readonly string[] = [];

/** The rows of a text or of a list that nothing can be done with. */
export const plainRows = (items: readonly string[]): readonly PassageRow[] =>
  items.map((text, index) => plainRow(String(index), text, null, index));

const plainRow = (
  key: string,
  text: string,
  quantity: string | null,
  entry: number,
): PassageRow => ({
  kind: 'passage',
  key,
  id: null,
  text,
  quantity,
  entry,
  ingredient: null,
  hippo: null,
  changed: null,
  mine: null,
  annotation: null,
  near: null,
  removals: NO_REMOVAL,
});

const isOfIngredient = ({ path, change }: Passage) =>
  path.startsWith('ingredients/') && change !== 'annotated';

/** The line of what the user alone wrote. */
export function mineRow(
  mine: Passage,
  {
    kind,
    entry = 0,
    near = null,
  }: Partial<Pick<PassageRow, 'entry' | 'near'>> & {
    kind: PassageRow['kind'];
  },
): LiftableRow {
  const [name, quantity] = [mine.text ?? '', mine.quantity];
  return {
    ...plainRow(mine.id, name, quantity, entry ?? 0),
    kind,
    id: mine.id,
    ingredient: isOfIngredient(mine) ? { name, quantity, group: null, note: null } : null,
    mine,
    near,
  };
}

const ingredientsOf = (fiche: ShownFiche['fiche']): readonly Ingredient[] =>
  (fiche as { ingredients?: readonly Ingredient[] } | null | undefined)?.ingredients ?? [];

/** The rows of each field, by the name its template gives it: a list, or the path of a text on its own. */
export function rowsOf(shown: ShownFiche): PassageRows {
  const { analyzedAt } = shown;
  const fields = new Map<string, readonly PassageRow[]>();
  for (const [at, slots] of passageSlots(shown)) {
    const ofRecipe = at === 'ingredients';
    let read = 0;
    const rows = slots.flatMap((slot): PassageRow[] => {
      const { path, text, quantity, changed, annotated, removed, added } = slot;
      const isRemoved = removed.length > 0;
      const hippo =
        analyzedAt === null || !isShown(text)
          ? null
          : { path, analyzedAt, text, quantity: quantity === '' ? null : quantity };
      const entry = isRemoved ? null : read++;
      const id = hippo && JSON.stringify([analyzedAt, path, text, quantity]);
      const own: PassageRow = {
        kind: 'passage',
        key: path,
        id,
        text: changed === null ? text : (changed.text ?? ''),
        quantity: changed === null ? (hippo?.quantity ?? null) : changed.quantity,
        entry,
        ingredient: !ofRecipe
          ? null
          : ((entry === null
              ? ingredientsOf(shown.hippo)[slot.entry]
              : ingredientsOf(shown.fiche)[entry]) ?? null),
        hippo,
        changed,
        mine: null,
        annotation:
          annotated === null || isRemoved
            ? null
            : mineRow(annotated, { kind: 'annotation', near: id }),
        near: null,
        removals: removed,
      };
      return [
        own,
        ...added.map((passage) => {
          const rank = read++;
          return {
            ...mineRow(passage, { kind: 'passage', entry: rank, near: id }),
            ingredient: ofRecipe ? (ingredientsOf(shown.fiche)[rank] ?? null) : null,
          };
        }),
      ];
    });
    fields.set(at, rows);
  }
  return fields;
}

const isNamed = (row: PassageRow, id: string): row is LiftableRow => row.id === id;

/** The line of this name, that of a removed passage included; null once the fiche has it no more. */
function lineOf(rows: PassageRows, id: string): LiftableRow | null {
  for (const field of rows.values()) {
    for (const row of field) {
      if (row.annotation?.id === id) {
        return row.annotation;
      }
      if (isNamed(row, id)) {
        return row;
      }
    }
  }
  return null;
}

/** The passage the layer knows by this name; null once the fiche has it no more, or shows it no more. */
export function rowOf(rows: PassageRows, id: string): PassageRow | null {
  const row = lineOf(rows, id);
  return row?.entry === null ? null : row;
}

/**
 * The line that is read right before this one, which the user added: the last one over it in its field, or,
 * for one that is not there yet, the one it will come after. Null when all that was over it is removed.
 */
export function lineBefore(
  rows: PassageRows,
  { id, near }: Pick<LiftableRow, 'id' | 'near'>,
): PassageRow | null {
  for (const field of rows.values()) {
    const at = field.findIndex((row) => row.id === id);
    if (at !== -1) {
      return field.slice(0, at).findLast(({ entry }) => entry !== null) ?? null;
    }
  }
  return near === null ? null : rowOf(rows, near);
}

/** The ids that what is added right after this line comes between, in the order the fiche reads them (D3). */
export function placeAfter(
  rows: PassageRows,
  { id, mine }: Pick<LiftableRow, 'id' | 'mine'>,
): [low: string | null, high: string | null] {
  const field = [...rows.values()].find((each) => each.some((row) => row.id === id)) ?? [];
  const next = field[field.findIndex((row) => row.id === id) + 1];
  return [mine?.id ?? null, next?.mine?.id ?? null];
}

/** The line right above this one in its list; null for the first, and for what is in no list. */
export function lineAbove(rows: PassageRows, id: string): string | null {
  for (const field of rows.values()) {
    const at = field.findIndex((row) => row.id === id);
    if (at !== -1) {
      return field[at - 1]?.id ?? null;
    }
  }
  return null;
}

/** The lines under this one, or under the one it is noted on, in the same box: what it pushes as it comes. */
export function linesUnder(rows: PassageRows, id: string): string[] {
  for (const field of rows.values()) {
    const at = field.findIndex((row) => row.id === id || row.annotation?.id === id);
    if (at !== -1) {
      const group = field[at]!.ingredient?.group ?? null;
      const under = field.slice(at + 1);
      const end = under.findIndex(({ ingredient }) => (ingredient?.group ?? null) !== group);
      return (end === -1 ? under : under.slice(0, end)).flatMap((row) =>
        row.id === null ? [] : [row.id],
      );
    }
  }
  return [];
}

/** The title « Noté par toi », among the anchors: where VoiceOver goes once its last card is gone. */
export const NOTED_TITLE = 'noted by you';

const isDrawn = ({ fiche }: ShownFiche) =>
  fiche !== undefined && fiche !== null && templateFor(fiche).kind !== 'fallback';

/** What is read under « Noté par toi »: what has no place in the fiche, and all of it when no template draws it. */
export function leftRowsOf(shown: ShownFiche): readonly LiftableRow[] {
  const { left, annotations, touched } = shown;
  const without = isDrawn(shown)
    ? left
    : [
        ...left,
        ...annotations,
        ...[...touched.values()].flatMap(({ changed, added }) =>
          changed === null ? added : [changed, ...added],
        ),
      ].sort((one, other) => (one.id < other.id ? -1 : 1));
  return without.map((passage, index) =>
    mineRow(passage, { kind: 'left', near: without[index + 1]?.id ?? NOTED_TITLE }),
  );
}

/** The line of this name wherever the screen reads it: its `entry` is null for a removed passage. */
export const rowIn = (shown: ShownFiche, id: string): LiftableRow | null =>
  (isDrawn(shown) ? lineOf(rowsOf(shown), id) : null) ??
  leftRowsOf(shown).find((row) => row.id === id) ??
  null;

/** Of a fiche: its passages that can be lifted, and those its user wrote in. */
export type PassageCount = {
  all: number;
  /** Changed, annotated or added, and read in the fiche (RG-145). */
  mine: number;
  /** Whose words go down with a new analysis: the same, and those changed then removed (RG-165). */
  down: number;
};

export const NO_PASSAGE: PassageCount = { all: 0, mine: 0, down: 0 };

export function countPassages(shown: ShownFiche): PassageCount {
  const rows = isDrawn(shown) ? [...rowsOf(shown).values()].flat() : [];
  const known = rows.filter(({ id }) => id !== null);
  const written = known.filter(
    ({ changed, mine, annotation }) => changed !== null || mine !== null || annotation !== null,
  );
  const isRead = ({ entry }: PassageRow) => entry !== null;
  return {
    all: known.filter(isRead).length,
    mine: written.filter(isRead).length,
    down: written.length,
  };
}
