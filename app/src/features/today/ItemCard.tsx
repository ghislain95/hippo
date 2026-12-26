import { useRouter } from 'expo-router';
import { memo, useCallback, useState, type Ref } from 'react';
import { StyleSheet, type ViewInstance } from 'react-native';

import { cardLabel, percentRead } from '@/features/library/itemText';
import type { LibraryEntry } from '@/features/offline/queries';
import { placeKept } from '@/features/offline/reading';
import type { ItemGestures } from '@/features/offline/useGestures';
import { categoryColour } from '@/ui/colour';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { ProgressBar } from '@/ui/ProgressBar';
import { SwipeRow } from '@/ui/SwipeRow';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { CardButtons, REST_MS } from './CardButtons';
import { CoverCard } from './CoverCard';
import { actionFor, itemActionTexts, type ItemAction } from './itemActions';
import { FilingLine, NatureLine, SmallCard } from './SmallCard';
import { useItemActions } from './useItemActions';

type Props = {
  entry: LibraryEntry;
  /** The action of each side of a swipe (RG-137). */
  gestures: ItemGestures;
  reducedMotion: boolean;
  /** The first of the block: large, but at the accessibility sizes. */
  lead?: boolean;
  /** One of its buttons is pressed (`ReadingBlock` takes no touch for a moment). */
  onButton?: () => void;
  /** An action took it out of « À lire » (`ReadingBlock` moves the focus of VoiceOver). */
  onLeft?: () => void;
  /** Its button. */
  ref?: Ref<ViewInstance>;
};

/**
 * One item of « À lire », as one button from which its fiche grows (cards-that-open design D1). It
 * swipes, and a long press or VoiceOver gives every action (RG-137, reading-gestures design D8); the two
 * buttons under it do what its swipes do (today-scene design D11). The first of the block is large; the
 * same card otherwise.
 */
export const ItemCard = memo(function ItemCard({
  entry,
  gestures,
  reducedMotion,
  lead = false,
  onButton,
  onLeft,
  ref,
}: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  // A plain style for the menu's link (`ContextMenu`): the pressed look by hand.
  const [pressed, setPressed] = useState(false);
  const [wasFirst] = useState(lead);
  const leads = lead && !large;
  const { summary, category } = entry;
  const { actions, run, round } = useItemActions(entry);

  const done = useCallback(
    async (action: ItemAction, undoAfter?: number) => {
      const ran = await run(action, undoAfter);
      if (ran && action.leaves) {
        onLeft?.();
      }
      return ran;
    },
    [onLeft, run],
  );
  const menu: MenuAction[] = [
    {
      key: 'open',
      title: itemActionTexts.open,
      icon: 'arrow.up.right.square',
      // By a push: no card is under the finger.
      onPress: () => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } }),
    },
    ...actions.map((action): MenuAction => ({
      key: action.key,
      title: action.title,
      icon: action.icon,
      onPress: () => void done(action),
    })),
  ];
  // VoiceOver opens it by activating it: « Ouvrir » is the menu's only.
  const accessibility = menuAccessibility(menu.slice(1));

  const sides = {
    right: actionFor(actions, gestures.right),
    left: actionFor(actions, gestures.left),
  };

  return (
    <>
      <SwipeRow
        // « Annuler » of an action that took it out: drawn again at rest (design D8).
        key={round}
        shape={{ kind: 'card', pressed }}
        reducedMotion={reducedMotion}
        actions={sides}
        onSwiped={done}
      >
        <ContextMenu
          actions={menu}
          opens={{ href: { pathname: '/item/[id]', params: { id: summary.id } } }}
        >
          <Pressable
            ref={ref}
            testID="reading-card"
            givesWay={false}
            // `role`, as on the rows (ShelfRow): it wins over the link's `role="link"`.
            role="button"
            accessibilityLabel={cardLabel(entry)}
            {...accessibility}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            style={{
              ...styles.card,
              minHeight: theme.sizes.target,
              borderRadius: theme.radius.card,
              borderColor: theme.colors.border,
              backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
            }}
          >
            {leads ? (
              <CoverCard entry={entry} size="body" appears={!wasFirst && !reducedMotion}>
                <FilingLine entry={entry} />
                <NatureLine entry={entry} />
              </CoverCard>
            ) : (
              <SmallCard entry={entry} />
            )}
            {placeKept(summary) ? (
              <ProgressBar
                percent={percentRead(summary)}
                colour={categoryColour(category?.color, theme.scheme, theme.colors.accent)}
                height="thinBar"
              />
            ) : null}
          </Pressable>
        </ContextMenu>
      </SwipeRow>
      {/* Neither in what slides nor in the link of the card: they never open the item. */}
      <CardButtons
        sides={sides}
        margin={leads ? theme.spacing.lg : theme.spacing.md}
        onPress={(action) => {
          onButton?.();
          void done(action, REST_MS);
        }}
      />
    </>
  );
});

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
