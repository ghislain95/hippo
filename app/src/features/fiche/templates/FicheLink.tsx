import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { isOpenable } from '@/ui/links';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';

type Link = components['schemas']['FicheLink'];

/**
 * A link of the fiche: its label and its URL, opened outside the app when http or https; a URL
 * used as its own label is written once.
 */
export function FicheLink({ link }: { link: Link }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const openable = isOpenable(link.url);
  const text = (
    <>
      <ThemedText color={openable ? 'accent' : 'text'} selectable={link.label === link.url}>
        {link.label}
      </ThemedText>
      {link.label === link.url ? null : (
        <ThemedText size="caption" color="textMuted" selectable>
          {link.url}
        </ThemedText>
      )}
    </>
  );
  if (!openable) {
    return <View style={{ gap: theme.spacing.xxs }}>{text}</View>;
  }
  const open = () => {
    setFailed(false);
    // The error is not kept: it can hold the URL (ADR-0027).
    Linking.openURL(link.url).catch(() => setFailed(true));
  };
  return (
    <View style={{ gap: theme.spacing.xxs }}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={link.label}
        onPress={open}
        style={({ pressed }) => ({
          gap: theme.spacing.xxs,
          minHeight: theme.sizes.target,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        {text}
      </Pressable>
      <Fold open={failed} gap={theme.spacing.xxs}>
        <ThemedText size="caption" color="danger" accessibilityRole="alert">
          {templateTexts.linkFailed}
        </ThemedText>
      </Fold>
    </View>
  );
}
