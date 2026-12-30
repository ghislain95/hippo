import { useRouter } from 'expo-router';
import { useLayoutEffect, useState, type Ref } from 'react';
import { Pressable as PlainPressable, StyleSheet, View, type ViewInstance } from 'react-native';

import type { FicheEntry } from '@/features/offline/queries';
import { Fold } from '@/ui/motion/Fold';
import { useFoldedRows } from '@/ui/motion/foldedRows';
import { Inked } from '@/ui/motion/Inked';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useLineFocus } from '@/ui/useLineFocus';

import { AddedBlock, RemoveFoot } from './AddedBlock';
import { RELATED } from './contents';
import { FoldedPart } from './FoldedPart';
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
  // The heading is still drawn while the block folds: gone for VoiceOver, it is not where to go.
  const isEmpty = links.length === 0;
  useLayoutEffect(() => {
    if (isEmpty) {
      endLine(null);
    }
  }, [isEmpty, endLine]);
  const { rows, settled } = useFoldedRows(useSame(shown), idOf);
  /** Of what is drawn, those that are there: a line that leaves has no rank any more. */
  const rankOf = (id: string) => shown.findIndex((link) => link.id === id);
  return (
    <FoldedPart open={!isEmpty} gap={theme.spacing.lg}>
      <AddedBlock
        id={RELATED}
        heading={relatedTexts.heading}
        origin={relatedOriginText(links.length)}
        // Where VoiceOver goes once the last line of several is removed.
        headingRef={endLine}
      >
        {rows.map(({ key, item: link, open, appears }, at) => (
          <FoldedPart
            key={key}
            open={open}
            appears={appears}
            // Only of a line on its way: the others have nothing to end.
            onSettled={open && !appears ? undefined : (isOpen) => settled(key, isOpen)}
          >
            <Inked>
              <LinkRow
                ref={lines[rankOf(key)]}
                link={link}
                first={at === 0}
                offline={offline}
                busy={busy}
                pending={pending?.otherId === link.id}
                // Another item: `navigate` opens it above this fiche, once for two presses in a row.
                onOpen={() => router.navigate({ pathname: '/item/[id]', params: { id: link.id } })}
                onRemove={() =>
                  remove({ itemId, otherId: link.id }, () => {
                    leftAt[rankOf(key)]?.();
                    leaving();
                  })
                }
              />
            </Inked>
          </FoldedPart>
        ))}
        <Fold open={others > 0}>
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
        </Fold>
      </AddedBlock>
    </FoldedPart>
  );
}

const idOf = ({ id }: Link) => id;

/** Made anew at each drawing: the same list as long as it says the same. */
function useSame(links: readonly Link[]): readonly Link[] {
  const said = JSON.stringify(links);
  const [kept, setKept] = useState({ said, links });
  if (kept.said === said) {
    return kept.links;
  }
  setKept({ said, links });
  return links;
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
