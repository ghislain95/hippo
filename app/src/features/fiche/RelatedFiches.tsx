import { useRouter } from 'expo-router';
import { useState, type Ref } from 'react';
import { Pressable as PlainPressable, StyleSheet, View, type ViewInstance } from 'react-native';

import type { FicheEntry } from '@/features/offline/queries';
import { Inked } from '@/ui/motion/Inked';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useLineFocus } from '@/ui/useLineFocus';

import { AddedBlock, RemoveFoot } from './AddedBlock';
import { RELATED } from './contents';
import { foldOf, LINKS_SHOWN, type Link } from './related';
import {
  relatedLabel,
  relatedOriginText,
  relatedText,
  relatedTexts,
  removeLinkLabel,
  seeOtherLinks,
} from './texts';
import { useLinkRemoval, useLinksOf } from './useLinkRemoval';
import { useRemovalSaid } from './useRemoval';

type Props = {
  entry: FicheEntry;
  /** The sync state is « offline »: the links are read and opened, « Retirer » waits. */
  offline: boolean;
};

/**
 * « Dans tes autres fiches » (RG-144, RG-145, related-items design D11): what the newer of two linked
 * fiches brings, and the way to the other; nothing without a link. Below the template, where it moves
 * neither the text nor the reading position.
 */
export function RelatedFiches({ entry, offline }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const itemId = entry.item.id;
  const { pending, busy, remove } = useLinkRemoval();
  const [unfolded, setUnfolded] = useState(false);
  const links = useLinksOf(entry);
  const { shown, others } = foldOf(links, unfolded);
  const { lines, leftAt, endLine } = useLineFocus(
    shown.map((link) => link.id),
    unfolded ? LINKS_SHOWN : null,
  );
  // Once the only link is removed, nothing is left here to give the focus to.
  const leaving = useRemovalSaid(links.length, relatedTexts.removed);
  if (links.length === 0) {
    return null;
  }
  return (
    <AddedBlock
      id={RELATED}
      heading={relatedTexts.heading}
      origin={relatedOriginText(links.length)}
      // Where VoiceOver goes once the last line of several is removed.
      headingRef={endLine}
    >
      {shown.map((link, index) => (
        <Inked key={link.id}>
          <LinkRow
            ref={lines[index]}
            link={link}
            first={index === 0}
            offline={offline}
            busy={busy}
            pending={pending?.otherId === link.id}
            // Another item: `navigate` opens it above this fiche, once for two presses in a row.
            onOpen={() => router.navigate({ pathname: '/item/[id]', params: { id: link.id } })}
            onRemove={() =>
              remove({ itemId, otherId: link.id }, () => {
                leftAt[index]?.();
                leaving();
              })
            }
          />
        </Inked>
      ))}
      {others === 0 ? null : (
        <PlainPressable
          accessibilityRole="button"
          onPress={() => setUnfolded(true)}
          style={({ pressed }) => [
            styles.others,
            {
              minHeight: theme.sizes.target,
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.md,
              borderTopColor: theme.colors.border,
              backgroundColor: pressed ? theme.colors.border : undefined,
            },
          ]}
        >
          <ThemedText size="callout" color="accent">
            {seeOtherLinks(others)}
          </ThemedText>
        </PlainPressable>
      )}
    </AddedBlock>
  );
}

type LinkProps = {
  ref?: Ref<ViewInstance>;
  link: Link;
  first: boolean;
  offline: boolean;
  /** Another network write waits: « Retirer » too. */
  busy: boolean;
  /** Its own removal waits for its answer. */
  pending: boolean;
  onOpen: () => void;
  onRemove: () => void;
};

/** One link: the sentence and the title of the other fiche, one button that opens it; « Retirer ». */
function LinkRow({ ref, link, first, offline, busy, pending, onOpen, onRemove }: LinkProps) {
  const theme = useTheme();
  return (
    <View
      style={{
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.colors.border,
      }}
    >
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={relatedLabel(link)}
        onPress={onOpen}
        style={({ pressed }) => ({
          gap: theme.spacing.xs,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.sm,
          backgroundColor: pressed ? theme.colors.border : undefined,
        })}
      >
        <ThemedText>{link.adds}</ThemedText>
        <ThemedText size="callout" color="accent" weight="semibold">
          {relatedText(link)}
        </ThemedText>
      </Pressable>
      <RemoveFoot
        label={removeLinkLabel(link.title)}
        offline={offline}
        busy={busy}
        pending={pending}
        onPress={onRemove}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  others: {
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
});
