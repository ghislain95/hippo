import { useContext, useEffect, type ReactNode } from 'react';
import { Pressable } from 'react-native';

import { menuAccessibility } from '@/ui/menuAccessibility';
import { ThemedText } from '@/ui/ThemedText';
import type { TextSize } from '@/ui/theme/theme';

import { useTitleOf } from '../Anchor';
import { ByYou } from '../ByYou';
import type { LiftableRow, PassageRow, PassageValues } from '../editing/passageRows';
import type { PassageLook, Passages } from '../editing/passagesContext';
import { useLiveOf } from '../live';
import { FicheText } from './FicheText';
import { isAddition, plainText, type TextEdit } from './inlineText';
import { KeptContext, usePassage } from './PassageEntry';
import { PassageNote } from './PassageNote';
import { spokenText } from './spokenText';

/** What the layer needs to know of a passage on the page, as it was last drawn. */
export function useTarget({ targets, near }: Passages, row: LiftableRow, look: PassageLook) {
  const { id } = row;
  useEffect(() => {
    targets.set(id, { row, look });
    if (row.near !== null) {
      near.set(id, row.near);
    }
  });
  useEffect(
    () => () => {
      targets.delete(id);
    },
    [targets, id],
  );
}

/** Whether the layer draws it: it alone is drawn again for that. */
export const useIsAway = ({ hidden }: Passages, id: string) => useLiveOf(hidden, (at) => at === id);

/** Without one, letting go after a long press, which iOS selects and copies with, would be a touch too. */
export const leftToIos = () => undefined;

export type PassageTextProps = {
  row: PassageRow;
  size?: TextSize;
  /** Its text has no mark: it is drawn as it is written. */
  plain?: boolean;
  /** As `FicheText`. */
  editsOf?: (plain: string) => readonly TextEdit[];
  /** « Pour 2 personnes », of a text in which `editsOf` recalculates something. */
  writtenFor?: string | null;
  /** Another drawing than the one of a text, and what it is said of. */
  drawn?: { about: string; draw: (text: string) => ReactNode };
};

/**
 * The text of a line. A touch on a passage lifts it (`PassageLayer`), which then draws it; a long press is
 * left to iOS. One view for VoiceOver, with its actions: a text of React Native has none (`ItemTitle`).
 */
export function PassageText({
  row,
  size = 'body',
  plain = false,
  editsOf,
  writtenFor = null,
  drawn,
}: PassageTextProps) {
  const passage = usePassage(row);
  const draw = ({ text }: PassageValues) =>
    drawn !== undefined ? (
      drawn.draw(text)
    ) : plain ? (
      <ThemedText size={size} selectable>
        {text}
      </ThemedText>
    ) : (
      <FicheText text={text} size={size} editsOf={editsOf} />
    );
  if (passage === null) {
    return draw(row);
  }
  const writtenForIn = (text: string) =>
    (editsOf?.(plainText(text)) ?? []).some((edit) => !isAddition(edit)) ? writtenFor : null;
  const look: PassageLook = {
    draw,
    drawAdded: drawn === undefined ? draw : ({ text }) => <FicheText text={text} size={size} />,
    read: ({ text }) => (plain ? text : spokenText(text, editsOf)),
    size,
    about: drawn?.about ?? null,
    writtenFor: writtenForIn(row.text),
    hippoFor: row.hippo === null ? null : writtenForIn(row.hippo.text),
  };
  return <Touched {...passage} look={look} />;
}

type TouchedProps = { passages: Passages; row: LiftableRow; look: PassageLook };

function Touched({ passages, row, look }: TouchedProps) {
  const { id } = row;
  const away = useIsAway(passages, id);
  const kept = useContext(KeptContext);
  useTarget(passages, row, look);
  const raise = () => passages.raise(id);
  return (
    <>
      <Pressable
        ref={useTitleOf(id)}
        {...menuAccessibility(passages.actionsOf(row))}
        onPress={raise}
        onLongPress={leftToIos}
        style={{ opacity: away ? 0 : 1 }}
      >
        {look.draw(row)}
      </Pressable>
      {row.changed === null && row.mine === null ? null : (
        <ByYou
          key={kept}
          added={row.mine !== null}
          away={away}
          arrives={kept > 0}
          onPress={raise}
        />
      )}
      {row.annotation === null ? null : <PassageNote passages={passages} row={row.annotation} />}
    </>
  );
}
