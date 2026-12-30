import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Fold } from '@/ui/motion/Fold';
import { Inked } from '@/ui/motion/Inked';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { CitedPage, FoundSentence } from './supplement';
import { templateTexts } from './texts';

/**
 * What the AI found on the web, by itself (RG-143) or because the note asked for it (RG-158): each
 * sentence with the sites it comes from, which open their page (RG-145).
 */
export function FoundSentences({ sentences }: { sentences: readonly FoundSentence[] }) {
  return sentences.map((sentence, index) => (
    // With its text: another sentence at the same place has not failed to open anything.
    <Inked key={`${index} ${sentence.text}`}>
      <Sentence sentence={sentence} />
    </Inked>
  ));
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
      <Fold open={failed}>
        <ThemedText
          size="caption"
          color="danger"
          accessibilityRole="alert"
          style={{ paddingBottom: theme.spacing.sm }}
        >
          {templateTexts.linkFailed}
        </ThemedText>
      </Fold>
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
