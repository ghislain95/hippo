import * as Clipboard from 'expo-clipboard';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { codeColours } from './code/codeColours';
import { highlight } from './code/highlight';
import { codeTexts } from './texts';

type Props = {
  language: string;
  code: string;
  caption?: string | null;
};

/** How long « Copié » is shown. */
const COPIED_MS = 2_000;

/**
 * A code block of a fiche (item-fiche design D10, RG-41): its language, its code verbatim in
 * monospace, scrolled sideways and never wrapped, selectable, its caption below, and « Copier ».
 * The code is coloured by its language (fiche-templates design D7, D8): one text holds the whole
 * code, its coloured pieces as nested spans, so that it is selected as one and follows the text
 * size; « Copier » copies the stored code, never the pieces.
 */
export function CodeBlock({ language, code, caption }: Props) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const lines = useMemo(() => highlight(code, language), [code, language]);
  const colours = codeColours[theme.scheme];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  const copy = () => {
    Clipboard.setStringAsync(code)
      .then(() => {
        if (!mounted.current) {
          return;
        }
        if (timer.current !== null) {
          clearTimeout(timer.current);
        }
        setCopied(true);
        AccessibilityInfo.announceForAccessibility(codeTexts.copied);
        timer.current = setTimeout(() => {
          timer.current = null;
          setCopied(false);
        }, COPIED_MS);
      })
      // Nothing was copied: « Copier » stays, and nothing is logged (the code is content).
      .catch(() => undefined);
  };

  return (
    <View
      testID="code-block"
      style={[
        styles.block,
        {
          borderRadius: theme.radius.control,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <View
        style={[
          styles.header,
          {
            gap: theme.spacing.sm,
            paddingLeft: theme.spacing.md,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <ThemedText size="caption" color="textMuted" mono style={styles.language}>
          {language}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={codeTexts.copyLabel}
          onPress={copy}
          style={({ pressed }) => ({
            justifyContent: 'center',
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.md,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Turned face={copied} style={styles.said}>
            <ThemedText size="caption" weight="semibold" color="accent">
              {copied ? codeTexts.copied : codeTexts.copy}
            </ThemedText>
          </Turned>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        contentContainerStyle={{ padding: theme.spacing.md }}
      >
        <ThemedText size="callout" mono selectable>
          {lines.map((line, row) => (
            // Lines and pieces never move: their position is their identity.
            <Fragment key={row}>
              {row > 0 ? '\n' : null}
              {line.map((piece, at) =>
                piece.role === null ? (
                  piece.text
                ) : (
                  <Text key={at} style={colours[piece.role]}>
                    {piece.text}
                  </Text>
                ),
              )}
            </Fragment>
          ))}
        </ThemedText>
      </ScrollView>
      {caption ? (
        <ThemedText
          size="caption"
          color="textMuted"
          style={{ paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md }}
        >
          {caption}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  said: {
    alignItems: 'center',
  },
  block: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  language: {
    flex: 1,
  },
});
