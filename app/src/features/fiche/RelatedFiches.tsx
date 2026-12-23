import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import {
  AccessibilityInfo,
  Pressable as PlainPressable,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';

import { WritePending } from '@/features/classification/WritePending';
import type { FicheEntry } from '@/features/offline/queries';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useLineFocus } from '@/ui/useLineFocus';

import { Anchor, useTitleOf } from './Anchor';
import { RELATED } from './contents';
import { foldOf, LINKS_SHOWN, type Link } from './related';
import {
  menuTexts,
  relatedLabel,
  relatedOriginText,
  relatedText,
  relatedTexts,
  removeLinkLabel,
  seeOtherLinks,
} from './texts';
import { useLinkRemoval, useLinksOf } from './useLinkRemoval';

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
  const removal = useLinkRemoval(entry.item.id);
  const [unfolded, setUnfolded] = useState(false);
  const links = useLinksOf(entry);
  const { shown, others } = foldOf(links, unfolded);
  const { lines, leftAt, endLine } = useLineFocus(
    shown.map((link) => link.id),
    unfolded ? LINKS_SHOWN : null,
  );
  /** Where VoiceOver goes from the « Sommaire », and once the last line is removed. */
  const title = useTitleOf(RELATED);
  const heading = useCallback(
    (view: ViewInstance | null) => {
      endLine(view);
      title(view);
    },
    [endLine, title],
  );
  // Once the only link is removed, nothing is left here to give the focus to: it is said.
  const removedHere = useRef(false);
  useEffect(() => {
    if (links.length === 0 && removedHere.current) {
      AccessibilityInfo.announceForAccessibility(relatedTexts.removed);
    }
    removedHere.current = false;
  }, [links.length]);
  if (links.length === 0) {
    return null;
  }
  return (
    <Anchor id={RELATED} style={{ gap: theme.spacing.sm }}>
      <View style={{ gap: theme.spacing.xxs }}>
        {/* A view of its own, that VoiceOver can go to; not a `SectionTitle`, read a second time. */}
        <View
          ref={heading}
          accessible
          accessibilityRole="header"
          accessibilityLabel={relatedTexts.heading}
        >
          <ThemedText size="subheading" weight="bold">
            {relatedTexts.heading}
          </ThemedText>
        </View>
        <ThemedText size="callout" color="textMuted">
          {relatedOriginText(links.length)}
        </ThemedText>
      </View>
      <View
        style={[
          styles.group,
          {
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        {shown.map((link, index) => (
          <LinkRow
            key={link.id}
            ref={lines[index]}
            link={link}
            first={index === 0}
            offline={offline}
            busy={removal.busy}
            pending={removal.pending === link.id}
            // Another item: `navigate` opens it above this fiche, once for two presses in a row.
            onOpen={() => router.navigate({ pathname: '/item/[id]', params: { id: link.id } })}
            onRemove={() =>
              removal.remove(link.id, () => {
                leftAt[index]?.();
                removedHere.current = true;
              })
            }
          />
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
      </View>
    </Anchor>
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

/**
 * One link: the sentence and the title of the other fiche, one button that opens it; « Retirer », and
 * beside it « Envoi au serveur… » while it waits, below it when the text is too large.
 */
function LinkRow({ ref, link, first, offline, busy, pending, onOpen, onRemove }: LinkProps) {
  const theme = useTheme();
  const disabled = offline || busy;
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
          accessibilityLabel={removeLinkLabel(link.title)}
          accessibilityHint={offline ? menuTexts.needsNetwork : undefined}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onRemove}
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
            {relatedTexts.remove}
          </ThemedText>
          {offline ? (
            <ThemedText size="caption" color="textMuted">
              {menuTexts.needsNetwork}
            </ThemedText>
          ) : null}
        </Pressable>
        <WritePending pending={pending} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  others: {
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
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
