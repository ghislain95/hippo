import { useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance, type ViewStyle } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { WrittenCover } from '@/features/covers/WrittenCover';
import {
  filingLabel,
  NO_BREAK_SPACE,
  readingText,
  standingOf,
  stateLabels,
} from '@/features/library/itemText';
import type { LibraryEntry } from '@/features/offline/queries';
import { DECORATION } from '@/ui/art/decoration';
import { Icon } from '@/ui/Icon';
import { Landing } from '@/ui/motion/Landing';
import { Pressable } from '@/ui/motion/Pressable';
import { INK_GROUND, ON_PICTURE } from '@/ui/onPicture';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ZoomLink } from '@/ui/ZoomLink';

import { EDGE, ON_DIVE } from './light';

type Props = {
  entry: LibraryEntry;
  /** Where it stands in its stop, its size included (`partsOf`); free at the accessibility sizes. */
  place: Pick<ViewStyle, 'width' | 'height' | 'marginTop' | 'alignSelf'>;
};

/**
 * An item of « Plonger » (dive design D3): its cover, with its category, where its reading stands and
 * its title written on it. One button, from which its fiche grows, and which settles once it is back.
 */
export function DiveCard({ entry, place }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const { summary, category } = entry;
  const reading = readingText(summary);
  const filed =
    category === null ? (standingOf(summary).unsorted ? 'À trier' : null) : oneLine(category.name);
  const onPicture = accessibilitySize ? null : styles.onPicture;
  const tint = accessibilitySize ? undefined : ON_PICTURE;
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const card = useRef<ViewInstance>(null);

  return (
    // On the water, which is dark in both themes: its outline is in the ink of what is written there.
    <Landing card={card} colour={ON_DIVE} style={place}>
      <ZoomLink href={{ pathname: '/item/[id]', params: { id: summary.id } }}>
        <Pressable
          ref={card}
          // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
          role="button"
          accessibilityLabel={[
            summary.title,
            filingLabel(entry),
            ...stateLabels(summary),
            reading.toLowerCase(),
          ]
            .filter((part) => part !== null)
            .join(', ')
            .replaceAll(NO_BREAK_SPACE, ' ')}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          style={StyleSheet.flatten([
            styles.card,
            {
              borderRadius: theme.radius.card,
              // Under its picture, and beyond it while its fiche goes back into it: iOS draws there the
              // background of the card, a white band on the water otherwise.
              backgroundColor: accessibilitySize ? theme.colors.surface : INK_GROUND,
              paddingBottom: accessibilitySize ? theme.spacing.lg : 0,
              opacity: pressed ? 0.8 : 1,
            },
            place,
            styles.inPlace,
          ])}
        >
          <WrittenCover
            entry={entry}
            size="body"
            minHeight={typeof place.height === 'number' ? place.height : 0}
            above={
              <View
                style={[
                  styles.row,
                  accessibilitySize ? styles.wrap : null,
                  { columnGap: theme.spacing.xs },
                ]}
              >
                {accessibilitySize || filed === null ? (
                  <ThemedText size="caption" color="textMuted" style={[styles.shrink, onPicture]}>
                    {filed === null ? reading : `${filed} · ${reading}`}
                  </ThemedText>
                ) : (
                  // One text for the eye; two, so that a long category gives way before the status.
                  <View style={[styles.row, styles.shrink]}>
                    <ThemedText size="caption" numberOfLines={1} style={[styles.shrink, onPicture]}>
                      {filed}
                    </ThemedText>
                    <ThemedText size="caption" style={onPicture}>
                      {` · ${reading}`}
                    </ThemedText>
                  </View>
                )}
                {summary.is_pinned ? (
                  <Icon name="pin.fill" color="accent" tintColor={tint} label="Épinglé" />
                ) : null}
                {summary.is_private ? (
                  <Icon name="lock.fill" tintColor={tint} label="Privé" />
                ) : null}
              </View>
            }
          />
          {accessibilitySize ? null : (
            <View
              {...DECORATION}
              style={[
                StyleSheet.absoluteFill,
                styles.edge,
                { borderRadius: theme.radius.card, borderColor: EDGE },
              ]}
            />
          )}
        </Pressable>
      </ZoomLink>
    </Landing>
  );
}

const styles = StyleSheet.create({
  inPlace: {
    // Above the whole of its place, which has it.
    marginTop: 0,
  },
  card: {
    overflow: 'hidden',
  },
  edge: {
    borderWidth: 1,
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
  onPicture: {
    color: ON_PICTURE,
  },
});
