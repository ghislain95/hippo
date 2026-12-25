import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { FicheEntry } from '@/features/offline/queries';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { AddedBlock, RemoveFoot } from './AddedBlock';
import { WEB } from './contents';
import { templateTexts, webTexts } from './texts';
import { useRemovalSaid } from './useRemoval';
import { useSupplementOf, useSupplementRemoval } from './useSupplementRemoval';
import type { CitedPage, FoundSentence } from './supplement';

type Props = {
  entry: FicheEntry;
  /** The sync state is « offline »: the sentences are read, a site still opens, « Retirer » waits. */
  offline: boolean;
};

/**
 * « Trouvé sur le web » (RG-143, RG-145, web-supplement design D13): what the AI found about the item
 * after its analysis, each sentence with the sites it comes from, which open their page. Nothing
 * without it: neither a waiting state nor a failure. It is removed whole.
 */
export function WebSupplement({ entry, offline }: Props) {
  const { id } = entry.item;
  const supplement = useSupplementOf(entry);
  const { pending, busy, remove } = useSupplementRemoval();
  const leaving = useRemovalSaid(supplement === null ? 0 : 1, webTexts.removed);
  if (supplement === null) {
    return null;
  }
  return (
    <AddedBlock id={WEB} heading={webTexts.heading} origin={supplement.origin}>
      {supplement.sentences.map((sentence, index) => (
        // With its text: another sentence at the same place has not failed to open anything.
        <Sentence key={`${index} ${sentence.text}`} sentence={sentence} />
      ))}
      <RemoveFoot
        label={webTexts.removeLabel}
        offline={offline}
        busy={busy}
        pending={pending !== null}
        onPress={() => remove(id, leaving)}
      />
    </AddedBlock>
  );
}

/** A sentence, that can be selected and does nothing when pressed, then the sites it comes from. */
function Sentence({ sentence: { text, lead, pages } }: { sentence: FoundSentence }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const open = (url: string) => {
    setFailed(false);
    // The error is not kept: it can hold the URL (ADR-0027).
    Linking.openURL(url).catch(() => setFailed(true));
  };
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.xs,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.colors.border,
      }}
    >
      <ThemedText selectable>{text}</ThemedText>
      <View style={[styles.pages, { columnGap: theme.spacing.md }]}>
        {pages.map((page, index) => (
          <Site
            key={`${index} ${page.url ?? page.text}`}
            page={page}
            lead={index === 0 ? lead : ''}
            onOpen={open}
          />
        ))}
      </View>
      {failed ? (
        <ThemedText
          size="caption"
          color="danger"
          accessibilityRole="alert"
          style={{ paddingBottom: theme.spacing.sm }}
        >
          {templateTexts.linkFailed}
        </ThemedText>
      ) : null}
    </View>
  );
}

type SiteProps = {
  page: CitedPage;
  /** « Source : » before the first site: in its text, so that VoiceOver has no stop of its own on it. */
  lead: string;
  onOpen: (url: string) => void;
};

/** The name of a site, whole, that opens the page cited; a plain text for what is not a web page. */
function Site({ page: { url, text, label }, lead, onOpen }: SiteProps) {
  const theme = useTheme();
  const size = [styles.site, { minHeight: theme.sizes.target, minWidth: theme.sizes.target }];
  const name = (
    <ThemedText
      size="callout"
      color="textMuted"
      accessibilityLabel={url === null ? label : undefined}
    >
      {lead}
      <ThemedText
        size="callout"
        color={url === null ? 'textMuted' : 'accent'}
        weight={url === null ? 'regular' : 'semibold'}
      >
        {text}
      </ThemedText>
    </ThemedText>
  );
  if (url === null) {
    return <View style={size}>{name}</View>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => onOpen(url)}
      drop={null}
      style={({ pressed }) => [size, { opacity: pressed ? 0.6 : 1 }]}
    >
      {name}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pages: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  site: {
    justifyContent: 'center',
    maxWidth: '100%',
  },
});
