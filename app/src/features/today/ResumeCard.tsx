import { useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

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
import { Icon } from '@/ui/Icon';
import { Landing } from '@/ui/motion/Landing';
import { Pressable } from '@/ui/motion/Pressable';
import { ProgressBar } from '@/ui/ProgressBar';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ZoomLink } from '@/ui/ZoomLink';

import { CoverCard } from './CoverCard';

type Props = {
  entry: LibraryEntry;
};

const HEADING = 'Reprendre la lecture';

/**
 * « Reprendre la lecture »: the item read last (RG-101), as a large cover with its progress under it.
 * One button, from which its fiche grows (today-scene design D7), and which settles once it is back.
 */
export function ResumeCard({ entry }: Props) {
  const theme = useTheme();
  const { summary, category } = entry;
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
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const card = useRef<ViewInstance>(null);

  return (
    <Landing card={card}>
      <ZoomLink href={{ pathname: '/item/[id]', params: { id: summary.id } }}>
        <Pressable
          ref={card}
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
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          raised="card"
          style={StyleSheet.flatten([
            styles.card,
            {
              borderRadius: theme.radius.card,
              borderColor: theme.colors.border,
              backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
            },
          ])}
        >
          <CoverCard entry={entry} size="subheading" overline={{ icon: 'clock', text: HEADING }}>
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
                {summary.is_pinned ? <Icon name="pin.fill" color="accent" label="Épinglé" /> : null}
                {summary.is_private ? <Icon name="lock.fill" label="Privé" /> : null}
              </View>
            ) : null}
            <View style={[styles.row, { gap: theme.spacing.sm }]}>
              <View style={styles.grow}>
                <ProgressBar
                  percent={percent}
                  colour={categoryColour(category?.color, theme.scheme, theme.colors.accent)}
                  height="bar"
                />
              </View>
              <ThemedText size="caption" color="textMuted">
                {percentText(summary)}
              </ThemedText>
            </View>
          </CoverCard>
        </Pressable>
      </ZoomLink>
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
