import { useCallback, type ReactNode, type RefCallback } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { WritePending } from '@/features/classification/WritePending';
import { InkStroke } from '@/ui/art/InkStroke';
import type { CardColours } from '@/ui/colour';
import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor, useTitleOf } from './Anchor';
import { menuTexts, removalTexts } from './texts';

type BlockProps = {
  /** Its key in the « Sommaire ». */
  id: string;
  heading: string;
  /** Who found and wrote what it holds (RG-145), under its heading; else in its card. */
  origin?: string;
  /** Of its card, when it is not one like the others. */
  colours?: CardColours;
  /** Also given the view of the heading. */
  headingRef?: RefCallback<ViewInstance>;
  /** The rows of its card, each in an `Inked`; the lines between them are theirs. */
  children: ReactNode;
};

/**
 * What the AI adds to a fiche from elsewhere than its source, apart from it (RG-145): what it found
 * on the web, what the user's other fiches bring, what it answers to his note (RG-158). A heading, its
 * origin in words, a card. Below the template, where it moves neither the text nor the reading
 * position. It enters as a section does (living-fiche design D4).
 */
export function AddedBlock({ id, heading, origin, colours, headingRef, children }: BlockProps) {
  const theme = useTheme();
  /** Where VoiceOver goes from the « Sommaire ». */
  const title = useTitleOf(id);
  const ref = useCallback(
    (view: ViewInstance | null) => {
      headingRef?.(view);
      title(view);
    },
    [headingRef, title],
  );
  return (
    <Anchor id={id} enters style={{ gap: theme.spacing.sm }}>
      <InkedColumn style={{ gap: theme.spacing.xxs }}>
        <View>
          {/* A view of its own, that VoiceOver can go to; not a `SectionTitle`, read a second time. */}
          <View ref={ref} accessible accessibilityRole="header" accessibilityLabel={heading}>
            <Title size="subheading" rises="part">
              {heading}
            </Title>
          </View>
          <InkStroke />
        </View>
        {origin === undefined ? null : (
          <Inked>
            <ThemedText size="callout" color="textMuted">
              {origin}
            </ThemedText>
          </Inked>
        )}
      </InkedColumn>
      <InkedColumn
        testID={`added-card-${id}`}
        style={[
          styles.card,
          {
            borderRadius: theme.radius.card,
            borderColor: colours?.edge ?? theme.colors.border,
            backgroundColor: colours?.ground ?? theme.colors.surface,
          },
        ]}
      >
        {children}
      </InkedColumn>
    </Anchor>
  );
}

type RemoveProps = {
  /** What VoiceOver reads: what is removed. */
  label: string;
  offline: boolean;
  /** Another network write waits: this one too. */
  busy: boolean;
  /** Its own removal waits for its answer. */
  pending: boolean;
  onPress: () => void;
};

/**
 * « Retirer », at the foot of what it removes, with the network only (RG-102), and beside it « Envoi
 * au serveur… » while it waits, below it when the text is too large.
 */
export function RemoveFoot({ label, offline, busy, pending, onPress }: RemoveProps) {
  const theme = useTheme();
  const disabled = offline || busy;
  return (
    <View
      style={[
        styles.foot,
        {
          columnGap: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.xs,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={offline ? menuTexts.needsNetwork : undefined}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        drop={null}
        style={({ pressed }) => [
          styles.remove,
          {
            minHeight: theme.sizes.target,
            minWidth: theme.sizes.target,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <ThemedText size="callout" color={disabled ? 'textMuted' : 'accent'}>
          {removalTexts.remove}
        </ThemedText>
        {offline ? (
          <ThemedText size="caption" color="textMuted">
            {menuTexts.needsNetwork}
          </ThemedText>
        ) : null}
      </Pressable>
      <WritePending pending={pending} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  foot: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  remove: {
    justifyContent: 'center',
    maxWidth: '100%',
  },
});
