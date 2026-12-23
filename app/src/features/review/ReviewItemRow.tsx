import { useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { correctionHref } from '@/features/classification';
import { HighlightedTitle } from '@/features/library/HighlightedTitle';
import type { ReviewEntry } from '@/features/offline/queries';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { useTheme } from '@/ui/theme/useTheme';

import { ReviewFiling, ReviewMeta, ReviewTags } from './ReviewParts';
import { CORRECT_ITEM, OPEN_ITEM, reviewRowLabel } from './texts';

type Props = {
  entry: ReviewEntry;
};

/**
 * An item filed since the last review (mockup R2, review design D6): its categories, title,
 * site and type, tags as chips, a proposed category or type with its badge (warning, as on the shelves).
 * A touch opens the item in the tab; a long press opens its native menu, « Ouvrir » and
 * « Corriger… », offered to VoiceOver too (review-correct design D1, D2): « Corriger… » opens the
 * Corriger sheet above the review, never disabled (D3). Memoised: a first review may list the whole
 * library.
 */
export const ReviewItemRow = memo(function ReviewItemRow({ entry }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { summary } = entry;
  // Not a style function: the link of the context menu drops it (ui/ContextMenu), so the pressed
  // state is kept here.
  const [pressed, setPressed] = useState(false);

  const open = useCallback(
    () => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } }),
    [router, summary.id],
  );
  const actions = useMemo<MenuAction[]>(
    () => [
      { key: 'open', title: OPEN_ITEM, icon: 'arrow.up.forward.app', onPress: open },
      {
        key: 'correct',
        title: CORRECT_ITEM,
        icon: 'slider.horizontal.3',
        onPress: () => router.push(correctionHref(summary.id)),
      },
    ],
    [open, router, summary.id],
  );
  const accessibility = useMemo(() => menuAccessibility(actions), [actions]);

  return (
    <ContextMenu actions={actions}>
      <Pressable
        testID="review-item"
        // `role`, not `accessibilityRole`: the link of the context menu passes `role="link"` to
        // the card, and a prop of the card itself wins over it.
        role="button"
        accessibilityLabel={reviewRowLabel(entry)}
        {...accessibility}
        onPress={open}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // Flattened: the menu's link (a Radix `Slot`) drops a style array.
        style={StyleSheet.flatten([
          styles.card,
          {
            gap: theme.spacing.xs,
            padding: theme.spacing.md,
            minHeight: theme.sizes.target,
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        <ReviewFiling entry={entry} />
        <HighlightedTitle title={summary.title} q="" lines={3} />
        <ReviewMeta entry={entry} />
        <ReviewTags entry={entry} />
      </Pressable>
    </ContextMenu>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
