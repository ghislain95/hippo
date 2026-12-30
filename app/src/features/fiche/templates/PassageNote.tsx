import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { SelfDrawnStroke } from '@/ui/art/InkStroke';
import { notedGround } from '@/ui/colour';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Fold } from '@/ui/motion/Fold';
import { entranceOf, movements } from '@/ui/motion/movements';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { useTitleOf } from '../Anchor';
import { noteLook } from '../editing/looks';
import type { LiftableRow } from '../editing/passageRows';
import { spokenKeyOf, type Passages } from '../editing/passagesContext';
import { NOTED_BY_YOU } from '../texts';
import { Arrival, useKept } from './PassageEntry';
import { leftToIos, useIsAway, useTarget } from './PassageText';

/**
 * What the user noted on a passage, unfolded under it, on the ochre of what they add to a fiche (RG-164,
 * fiche-passages design D11): a small wave of ink, « Noté par toi », then the text. A touch lifts it.
 */
export function PassageNote({ passages, row }: { passages: Passages; row: LiftableRow | null }) {
  // It comes at its height at once: the layer goes to where its text is. It leaves by folding.
  return (
    <Fold testID="passage-note-fold" open={row !== null} still={row !== null}>
      {row === null ? null : <Note passages={passages} row={row} />}
    </Fold>
  );
}

function Note({ passages, row }: { passages: Passages; row: LiftableRow }) {
  const { colors, radius, spacing } = useTheme();
  const { id, text } = row;
  const away = useIsAway(passages, id);
  const kept = useKept(passages, id);
  useTarget(passages, row, noteLook);
  // By its opacity alone: the layer measures where its text is. Made once: given again, it would play again.
  const [entering] = useState(() => (kept > 0 ? entranceOf('content', 0, true) : null));
  return (
    <Arrival passages={passages} id={id} done="restored">
      <View testID="passage-note-line" style={{ gap: spacing.sm, paddingBottom: spacing.xs }}>
        <NoteWave key={kept} draws={kept > 0} />
        <Animated.View style={entering}>
          <Pressable
            testID="passage-note"
            ref={useTitleOf(spokenKeyOf(id))}
            accessibilityLabel={`${NOTED_BY_YOU}, ${text}`}
            {...menuAccessibility(passages.actionsOf(row))}
            onPress={() => passages.raise(id)}
            onLongPress={leftToIos}
            style={{
              // The card of its text goes over what is above it: the title stays whole.
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.control,
              backgroundColor: notedGround(colors.background),
            }}
          >
            <ThemedText size="caption" weight="semibold">
              {NOTED_BY_YOU}
            </ThemedText>
            <View ref={useTitleOf(id)} style={{ opacity: away ? 0 : 1 }}>
              {noteLook.draw(row)}
            </View>
          </Pressable>
        </Animated.View>
      </View>
    </Arrival>
  );
}

/** The stroke of ink of the titles: drawn once its card has landed, when the text has just been kept. */
function NoteWave({ draws }: { draws: boolean }) {
  const [there, setThere] = useState(!draws);
  useEffect(() => {
    const timer = setTimeout(() => setThere(true), movements.enter.duration);
    return () => clearTimeout(timer);
  }, []);
  return <SelfDrawnStroke there={there} />;
}
