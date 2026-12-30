import { useRouter } from 'expo-router';
import { useCallback, useRef, useState, type RefCallback } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { cardMenu, type ItemAction } from '@/features/item-actions/itemActions';
import {
  categoryPath,
  filingLabel,
  kindIcons,
  metaLabels,
  metaParts,
  minutesLeft,
  NO_BREAK_SPACE,
  percentRead,
  percentText,
  placeText,
  standingOf,
  stateLabels,
} from '@/features/library/itemText';
import { StandingBadges } from '@/features/library/StandingBadges';
import type { LibraryEntry } from '@/features/offline/queries';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { categoryColour } from '@/ui/colour';
import { ContextMenu } from '@/ui/ContextMenu';
import { Icon } from '@/ui/Icon';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Landing } from '@/ui/motion/Landing';
import { Pressable } from '@/ui/motion/Pressable';
import { ProgressBar } from '@/ui/ProgressBar';
import { SwipeRow } from '@/ui/SwipeRow';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CoverCard } from './CoverCard';
import { useItemActions } from './useItemActions';

type Props = {
  entry: LibraryEntry;
  reducedMotion: boolean;
  /** An action took it out of « Reprendre la lecture » (`ResumeBlock` moves the focus of VoiceOver). */
  onLeft?: () => void;
  /** Its button. */
  ref?: RefCallback<ViewInstance>;
};

const HEADING = 'Reprendre la lecture';

/**
 * « Reprendre la lecture »: the item read last (RG-101), as a large cover with its progress under it.
 * One button, from which its fiche grows (today-scene design D7), and which settles once it is back.
 * Swiped to either side, it leaves, whatever the setting of « À lire »; a long press or VoiceOver gives
 * every action (fiche-read design D8).
 */
export function ResumeCard({ entry, reducedMotion, onLeft, ref }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { summary, category } = entry;
  const opened = { pathname: '/item/[id]', params: { id: summary.id } } as const;
  const { actions, run, round } = useItemActions(entry);
  const done = async (action: ItemAction) => {
    const ran = await run(action);
    if (ran && action.leaves) {
      onLeft?.();
    }
    return ran;
  };
  const menu = cardMenu(actions, {
    // By a push: no card is under the finger.
    open: () => router.navigate(opened),
    run: (action) => void done(action),
  });
  const stop = actions.find(({ key }) => key === 'stopResuming') ?? null;
  const percent = percentRead(summary);
  const minutes = minutesLeft(summary);
  const left = minutes === null ? null : `encore${NO_BREAK_SPACE}~${minutes}${NO_BREAK_SPACE}min`;
  // What is left to read takes the place of the reading time.
  const timeless = { ...summary, reading_minutes: null };
  const [origin, type] = metaParts(timeless, entry.contentTypeName);
  const written = (parts: (string | null | undefined)[]) => parts.filter((part) => part != null);
  const about = written([categoryPath(category), type, left]);
  const standing = standingOf(summary);
  const states = stateLabels(summary);
  // Not a style function: the link drops it (ui/ContextMenu), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const card = useRef<ViewInstance>(null);
  // For `Landing`, and for what gives it the focus of VoiceOver.
  const setCard = useCallback(
    (view: ViewInstance | null) => {
      card.current = view;
      ref?.(view);
    },
    [ref],
  );

  return (
    // Outside what swipes, which clips: its outline goes past the card.
    <Landing card={card}>
      <SwipeRow
        // « Annuler » of an action that took it out: drawn again at rest.
        key={round}
        shape={{ kind: 'card', pressed }}
        reducedMotion={reducedMotion}
        actions={{ right: stop, left: stop }}
        onSwiped={done}
      >
        <ContextMenu actions={menu} opens={{ href: opened }}>
          <Pressable
            ref={setCard}
            givesWay={false}
            // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
            role="button"
            accessibilityLabel={written([
              HEADING,
              summary.title,
              filingLabel(entry),
              ...metaLabels(timeless, entry.contentTypeName),
              left,
              ...states,
              placeText(summary),
            ])
              .join(', ')
              .replaceAll(NO_BREAK_SPACE, ' ')}
            // VoiceOver opens it by activating it: « Ouvrir » is the menu's only.
            {...menuAccessibility(menu.slice(1))}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            style={{
              ...styles.card,
              borderRadius: theme.radius.card,
              borderColor: theme.colors.border,
              backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
            }}
          >
            <CoverCard
              entry={entry}
              size="subheading"
              overline={{ icon: 'circle.lefthalf.filled', text: HEADING }}
            >
              {about.length === 0 ? null : (
                <View style={[styles.row, { gap: theme.spacing.xs }]}>
                  {category === null ? null : (
                    <CategoryIcon icon={category.icon} colour={category.color} />
                  )}
                  <ThemedText size="caption" color="textMuted" style={styles.shrink}>
                    {about.join(' · ')}
                  </ThemedText>
                </View>
              )}
              <View style={[styles.row, { gap: theme.spacing.xs }]}>
                <Icon name={kindIcons[summary.kind]} />
                <ThemedText size="caption" color="textMuted" style={styles.shrink}>
                  {origin}
                </ThemedText>
              </View>
              {states.length > 0 || standing.unsorted ? (
                <View
                  testID="resume-marks"
                  style={[styles.row, styles.wrap, { gap: theme.spacing.sm }]}
                >
                  <StandingBadges standing={standing} />
                  {summary.is_pinned ? (
                    <Icon name="pin.fill" color="accent" label="Épinglé" />
                  ) : null}
                  {summary.is_private ? <Icon name="lock.fill" label="Privé" /> : null}
                </View>
              ) : null}
              <View style={[styles.row, { gap: theme.spacing.sm }]}>
                <View style={styles.grow}>
                  <ProgressBar
                    percent={percent}
                    colour={categoryColour(category?.color, theme.scheme, theme.colors.accent)}
                    height="bar"
                    moves
                  />
                </View>
                <ThemedText size="caption" color="textMuted">
                  {percentText(summary)}
                </ThemedText>
              </View>
            </CoverCard>
          </Pressable>
        </ContextMenu>
      </SwipeRow>
    </Landing>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  wrap: {
    flexWrap: 'wrap',
  },
  shrink: {
    flexShrink: 1,
  },
  grow: {
    flex: 1,
  },
});
