import { useContext, useMemo } from 'react';
import { Pressable, View } from 'react-native';

import type { ShownFiche } from '@/features/offline/passages';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { useFoldedRows } from '@/ui/motion/foldedRows';
import { Reveal } from '@/ui/motion/Reveal';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { useTitleOf } from './Anchor';
import { leftLookOf } from './editing/looks';
import { leftRowsOf, quotedOf, type LiftableRow } from './editing/passageRows';
import { PassagesContext, spokenKeyOf, type Passages } from './editing/passagesContext';
import { FoldedPart } from './FoldedPart';
import { Arrival } from './templates/PassageEntry';
import { leftToIos, useIsAway, useTarget } from './templates/PassageText';
import { passageTexts, plainSpaces, quoteOf } from './texts';

/** The quote says which passage it was, no more. */
const MOST_LINES = 3;

/**
 * What the user wrote on a fiche that another one replaced (RG-165, fiche-passages design D11), at the end of
 * « Noté par toi »: a card each, with what Hippo had written there, then the words of the user.
 */
export function WordsLeft({ shown }: { shown: ShownFiche }) {
  const { spacing } = useTheme();
  const passages = useContext(PassagesContext);
  const rows = useMemo(() => leftRowsOf(shown), [shown]);
  const { rows: drawn, settled } = useFoldedRows(rows, keyOf);
  return passages === null ? null : (
    <>
      {drawn.map(({ key, item: row, open, appears }) => (
        // One that comes is simply there: `Arrival` brings back what is put back.
        <FoldedPart
          key={key}
          open={open}
          gap={spacing.lg}
          onSettled={open && !appears ? undefined : (isOpen) => settled(key, isOpen)}
        >
          <Reveal>
            <Arrival passages={passages} id={row.id} done="restored">
              <Card passages={passages} row={row} />
            </Arrival>
          </Reveal>
        </FoldedPart>
      ))}
    </>
  );
}

const keyOf = ({ key }: LiftableRow) => key;

function Card({ passages, row }: { passages: Passages; row: LiftableRow }) {
  const { colors, radius, spacing } = useTheme();
  const { id, mine } = row;
  const away = useIsAway(passages, id);
  const look = leftLookOf(row);
  useTarget(passages, row, look);
  const quote = mine === null ? null : quotedOf(mine);
  const said = quote === null ? passageTexts.addedByYou : quoteOf(quote.change, quote.text);
  return (
    <Pressable
      testID="words-left"
      ref={useTitleOf(spokenKeyOf(id))}
      accessibilityLabel={`${plainSpaces(said)}, ${look.read(row)}`}
      {...menuAccessibility(passages.actionsOf(row))}
      onPress={() => passages.raise(id)}
      onLongPress={leftToIos}
      style={{
        // The card of its text goes over what is above it: the caption stays whole.
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radius.card,
        backgroundColor: colors.surface,
      }}
    >
      <ThemedText size="callout" color="textMuted" numberOfLines={MOST_LINES}>
        {said}
      </ThemedText>
      <View ref={useTitleOf(id)} style={{ opacity: away ? 0 : 1 }}>
        {look.draw(row)}
      </View>
    </Pressable>
  );
}
