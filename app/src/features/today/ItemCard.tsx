import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { cardMenu, itemActions, type ItemAction } from '@/features/item-actions/itemActions';
import { cardLabel, percentRead } from '@/features/library/itemText';
import type { LibraryEntry } from '@/features/offline/queries';
import { placeKept } from '@/features/offline/reading';
import { categoryColour } from '@/ui/colour';
import { ContextMenu } from '@/ui/ContextMenu';
import { NEXT_CARD } from '@/ui/deckTexts';
import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { ProgressBar } from '@/ui/ProgressBar';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CoverCard } from './CoverCard';
import { FilingLine, NatureLine } from './SmallCard';

type Props = {
  entry: LibraryEntry;
  /** « 1 sur 5 », for VoiceOver; absent when it is alone. */
  place?: string;
  /** The user just brought it in front: VoiceOver goes to it. */
  takesFocus: boolean;
  onAction: (action: ItemAction) => void;
  /** « Suivante », for VoiceOver; absent when it is alone. */
  onNext?: () => void;
};

/** Before its drop of ink (ms): a slow finger that takes the card sideways has started by then. */
const PRESS_DELAY = 200;

/**
 * A card of the pile of « À lire », as one button from which its fiche grows (cards-that-open design D1).
 * A long press or VoiceOver gives every action (RG-137, reading-gestures design D8). What a finger does to
 * it sideways is the pile's (`ReadingPile`), where it leans as a whole instead of giving way; with reduced
 * motion, where nothing leans, it turns grey.
 */
export function ItemCard({ entry, place, takesFocus, onAction, onNext }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  // A plain style for the menu's link (`ContextMenu`): the pressed look by hand.
  const [pressed, setPressed] = useState(false);
  const view = useFocusWhen(takesFocus);
  const { summary, category } = entry;
  const opened = { pathname: '/item/[id]', params: { id: summary.id } } as const;
  const menu = cardMenu(itemActions(summary), {
    // By a push: no card is under the finger.
    open: () => router.navigate(opened),
    run: onAction,
  });
  // VoiceOver opens it by activating it: « Ouvrir » is the menu's only.
  const spoken: SpokenAction[] = menu.slice(1);
  if (onNext !== undefined) {
    spoken.push({ key: 'next', title: NEXT_CARD, onPress: onNext });
  }

  return (
    <ContextMenu actions={menu} opens={{ href: opened }}>
      <Pressable
        ref={view}
        testID="reading-card"
        givesWay={false}
        pressDelay={PRESS_DELAY}
        // `role`, as on the rows (ShelfRow): it wins over the link's `role="link"`.
        role="button"
        accessibilityLabel={cardLabel(entry)}
        accessibilityValue={place === undefined ? undefined : { text: place }}
        {...menuAccessibility(spoken)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          ...styles.card,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: pressed && reducedMotion ? theme.colors.border : theme.colors.surface,
        }}
      >
        <CoverCard entry={entry} size="body">
          <FilingLine entry={entry} />
          <NatureLine entry={entry} />
        </CoverCard>
        {placeKept(summary) ? (
          <ProgressBar
            percent={percentRead(summary)}
            colour={categoryColour(category?.color, theme.scheme, theme.colors.accent)}
            height="thinBar"
            moves
          />
        ) : null}
      </Pressable>
    </ContextMenu>
  );
}

const styles = StyleSheet.create({
  card: {
    // Behind a longer one, it fills its place.
    flexGrow: 1,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
