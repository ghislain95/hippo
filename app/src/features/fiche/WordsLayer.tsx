import { useMemo, useState } from 'react';

import type { components } from '@/api/schema.gen';
import { shownFiche } from '@/features/offline/passages';
import { cleanTitle, trimSpaces } from '@/features/offline/titleText';
import { useTheme } from '@/ui/theme/useTheme';

import { PassageLayer, type PassageEntryField, type PassageWords } from './editing/PassageLayer';
import type { FormNote } from './editing/PassageForm';
import {
  lineBefore,
  quotedOf,
  readValues,
  rowIn,
  rowsOf,
  type LiftableRow,
  type PassageValues,
} from './editing/passageRows';
import type { PassageTarget } from './editing/passagesContext';
import { MAX_PASSAGE_LENGTH, MAX_QUANTITY_LENGTH } from './editing/passageWrites';
import type { Lift, Lifted } from './editing/useLift';
import type { Live } from './live';
import { afterOf, passageTexts, quoteOf } from './texts';
import type { PassageChange } from './usePassageChange';

const firstLine = (text: string) => text.split('\n')[0]!;

const holdsAtMost = (text: string, max: number) => [...text].length <= max;

const isPassage = (clean: PassageWords['clean']) => (words: string) => {
  const kept = clean(words);
  return kept !== '' && holdsAtMost(kept, MAX_PASSAGE_LENGTH);
};
const prose: PassageWords = {
  clean: trimSpaces,
  allows: isPassage(trimSpaces),
  max: MAX_PASSAGE_LENGTH,
};
const name: PassageWords = { ...prose, clean: cleanTitle, allows: isPassage(cleanTitle) };
const quantity: PassageWords = {
  clean: cleanTitle,
  allows: (words) => holdsAtMost(cleanTitle(words), MAX_QUANTITY_LENGTH),
  max: MAX_QUANTITY_LENGTH,
};

type Props = {
  lift: Lift;
  lifted: Lifted;
  /** The passage it was lifted from: what was written there and by whom outlives the fiche (design D10). */
  target: PassageTarget;
  item: components['schemas']['Item'];
  change: PassageChange;
  /** The height of the bar of iOS. */
  top: number;
  /** The mascot of the end of the fiche is still there. */
  mascotWaits: Live<boolean>;
};

/** A passage of a fiche, lifted from it, then written, put back or removed (RG-164, design D10). */
export function WordsLayer({ item, target, change, ...layer }: Props) {
  const { colors, textSizes } = useTheme();
  const { look } = target;
  const { id, near } = target.row;
  const shown = useMemo(() => shownFiche(item), [item]);
  const found = useMemo(() => rowIn(shown, id), [shown, id]);
  const isRemoved = found?.entry === null;
  const here = isRemoved ? null : found;
  const [last, setLast] = useState<LiftableRow>(target.row);
  if (here !== null && here !== last) {
    setLast(here);
  }
  const row = last;
  const { kind, mine } = row;
  /** The line its field was opened on: what another iPhone writes there meanwhile is not lost. */
  const [opened, setOpened] = useState<LiftableRow | null>(null);
  if (opened === null && layer.lifted.phase === 'writing') {
    setOpened(row);
  }
  // Never read yet: what was read last is what it was opened from, under another name.
  const isAwaited = last === target.row || last.id !== id;
  const isComing = isRemoved || (target.isNew === true && isAwaited);
  const isIngredient = target.row.ingredient !== null;

  /** An ingredient has its quantity first, as it is read. */
  const toFields = (values: PassageValues) =>
    isIngredient ? [values.quantity ?? '', values.text] : [values.text];
  const toValues = (fields: readonly string[]): PassageValues =>
    isIngredient
      ? { quantity: cleanTitle(fields[0]!) || null, text: fields[1]! }
      : { quantity: null, text: fields[0]! };
  /** The passage an annotation is on, as it is read; what Hippo had written there for one gone down. */
  const quote = mine === null ? null : quotedOf(mine);
  const beside = kind === 'annotation' && near !== null ? rowIn(shown, near) : null;
  /** The line that what is added comes right after: of an ingredient its name, whatever the portions. */
  const before = kind === 'passage' && mine !== null ? lineBefore(rowsOf(shown), target.row) : null;
  const notes: FormNote[] = [];
  if (quote !== null) {
    const about = beside === null ? quote.text : readValues(beside);
    notes.push({ text: quoteOf(quote.change, firstLine(about)), lines: 1 });
  } else if (before !== null) {
    const line = readValues(before.ingredient === null ? before : { ...before, quantity: null });
    notes.push({ text: afterOf(firstLine(line)), lines: 1 });
  }
  if (look.writtenFor !== null) {
    notes.push({ text: look.writtenFor });
  }
  const asks = kind === 'annotation' || quote?.change === 'annotated';

  const style = { fontSize: textSizes[look.size], color: colors.text };
  const fields: PassageEntryField[] = isIngredient
    ? [
        { label: passageTexts.quantity, words: quantity, style, returns: 'next' },
        { label: passageTexts.ingredient, words: name, style, returns: 'keeps' },
      ]
    : [
        {
          label: look.about ?? (asks ? passageTexts.annotation : passageTexts.field),
          asks: asks ? passageTexts.toAnnotate : mine === null ? undefined : passageTexts.toAdd,
          named: look.about !== null,
          words: prose,
          style,
          returns: 'breaks',
        },
      ];
  const { hippo, changed } = row;
  return (
    <PassageLayer
      {...layer}
      values={toFields(row)}
      place={here !== null ? 'there' : isComing ? 'coming' : 'gone'}
      draw={(values) => look.draw(toValues(values))}
      read={(fields) => look.read(toValues(fields))}
      fields={fields}
      notes={notes}
      former={
        changed === null || hippo === null
          ? null
          : {
              title: passageTexts.hippoWrote,
              note: look.hippoFor,
              text: readValues(hippo),
              values: toFields(hippo),
              onPutBack: () => change.putBack(target.row),
              inCard: true,
            }
      }
      onKeep={async (values) => {
        const kept = await change.keep(opened ?? row, toValues(values));
        if (kept !== null && kept !== id) {
          layer.lift.follow(kept);
        }
        return kept !== null;
      }}
      actions={
        kind !== 'passage'
          ? []
          : [
              ...(mine === null
                ? [
                    {
                      key: 'annotate',
                      icon: 'square.and.pencil' as const,
                      word: passageTexts.annotate,
                      onPress: () => change.annotate(row),
                    },
                  ]
                : []),
              {
                key: 'add',
                icon: 'plus',
                word: passageTexts.add,
                onPress: () => change.add(row),
              },
            ]
      }
      onRemove={() => change.remove(target.row)}
      removeWord={kind === 'left' ? passageTexts.delete : passageTexts.remove}
    />
  );
}
