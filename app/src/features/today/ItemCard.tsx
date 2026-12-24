import { useRouter } from 'expo-router';
import { memo, useCallback, useState, type Ref } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { CoverImage } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import { HighlightedTitle } from '@/features/library/HighlightedTitle';
import {
  cardLabel,
  categoryPath,
  kindIcons,
  metaParts,
  percentRead,
  percentText,
  standingOf,
} from '@/features/library/itemText';
import { StandingBadges } from '@/features/library/StandingBadges';
import type { LibraryEntry } from '@/features/offline/queries';
import type { ItemGestures } from '@/features/offline/useGestures';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { categoryColour } from '@/ui/colour';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { Icon } from '@/ui/Icon';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { ProgressBar } from '@/ui/ProgressBar';
import { SwipeRow } from '@/ui/SwipeRow';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { actionFor, itemActionTexts, type ItemAction } from './itemActions';
import { useItemActions } from './useItemActions';

type Props = {
  entry: LibraryEntry;
  /** The action of each side of a swipe (RG-137). */
  gestures: ItemGestures;
  reducedMotion: boolean;
  /** An action took it out of « À lire » (`ReadingBlock` moves the focus of VoiceOver). */
  onLeft?: () => void;
  /** Its button. */
  ref?: Ref<ViewInstance>;
};

/**
 * One item of « À lire », as one button that opens it. It swipes, and a long press or VoiceOver
 * gives every action (RG-137, reading-gestures design D8).
 */
export const ItemCard = memo(function ItemCard({
  entry,
  gestures,
  reducedMotion,
  onLeft,
  ref,
}: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  // A plain style for the menu's link (`ContextMenu`): the pressed look by hand.
  const [pressed, setPressed] = useState(false);
  const { summary, category } = entry;
  const path = categoryPath(category);
  const standing = standingOf(summary);
  const read = summary.read_status === 'read';
  const inProgress = summary.read_status === 'in_progress';
  const meta = metaParts(summary, entry.contentTypeName);
  if (inProgress) {
    meta.push(percentText(summary));
  }
  const { actions, run, round } = useItemActions(entry);

  const done = useCallback(
    async (action: ItemAction) => {
      const ran = await run(action);
      if (ran && action.leaves) {
        onLeft?.();
      }
      return ran;
    },
    [onLeft, run],
  );
  const open = () => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } });
  const menu: MenuAction[] = [
    { key: 'open', title: itemActionTexts.open, icon: 'arrow.up.right.square', onPress: open },
    ...actions.map((action): MenuAction => ({
      key: action.key,
      title: action.title,
      icon: action.icon,
      onPress: () => void done(action),
    })),
  ];
  // VoiceOver opens it by activating it: « Ouvrir » is the menu's only.
  const accessibility = menuAccessibility(menu.slice(1));

  return (
    <SwipeRow
      // « Annuler » of an action that took it out: drawn again at rest (design D8).
      key={round}
      shape={{ kind: 'card' }}
      reducedMotion={reducedMotion}
      actions={{
        right: actionFor(actions, gestures.right),
        left: actionFor(actions, gestures.left),
      }}
      onSwiped={done}
    >
      <ContextMenu actions={menu}>
        <Pressable
          ref={ref}
          testID="reading-card"
          accessibilityRole="button"
          accessibilityLabel={cardLabel(entry)}
          {...accessibility}
          onPress={open}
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
          <View style={{ gap: theme.spacing.xs, padding: theme.spacing.md }}>
            <View style={[styles.row, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}>
              {category === null ? null : (
                <CategoryIcon icon={category.icon} colour={category.color} />
              )}
              {path === null ? null : (
                <ThemedText
                  size="caption"
                  color={read ? 'textMuted' : 'text'}
                  weight="semibold"
                  style={styles.shrink}
                >
                  {path}
                </ThemedText>
              )}
              <StandingBadges standing={standing} />
              <View style={[styles.row, styles.end, { gap: theme.spacing.sm }]}>
                {summary.is_pinned ? <Icon name="pin.fill" color="accent" label="Épinglé" /> : null}
                {summary.is_private ? <Icon name="lock.fill" label="Privé" /> : null}
                {read ? (
                  <View style={[styles.row, { gap: theme.spacing.xxs }]}>
                    <ThemedText size="caption" color="textMuted">
                      Lu
                    </ThemedText>
                    <Icon name="checkmark" />
                  </View>
                ) : null}
              </View>
            </View>
            <View style={[styles.beside, { gap: theme.spacing.md }]}>
              <View style={[styles.texts, { gap: theme.spacing.xs }]}>
                <HighlightedTitle title={summary.title} q="" lines={3} muted={read} />
                <View style={[styles.row, styles.start, { gap: theme.spacing.sm }]}>
                  <Icon name={kindIcons[summary.kind]} />
                  <ThemedText size="caption" color="textMuted" style={styles.shrink}>
                    {meta.join(' · ')}
                  </ThemedText>
                </View>
              </View>
              {/* At the largest sizes it would leave the title no room. */}
              {large ? null : (
                <CoverImage
                  id={summary.id}
                  cover={coverOf(summary)}
                  kind={summary.kind}
                  colour={category?.color}
                  place="card"
                />
              )}
            </View>
          </View>
          {inProgress ? (
            <ProgressBar
              percent={percentRead(summary)}
              colour={categoryColour(category?.color, theme.scheme, theme.colors.accent)}
              height="thinBar"
            />
          ) : null}
        </Pressable>
      </ContextMenu>
    </SwipeRow>
  );
});

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  start: {
    flexWrap: 'nowrap',
  },
  beside: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
  end: {
    marginLeft: 'auto',
  },
  shrink: {
    flexShrink: 1,
  },
});
