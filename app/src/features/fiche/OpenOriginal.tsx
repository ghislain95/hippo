import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { isOpenable } from '@/ui/links';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { originalTexts } from './texts';

/**
 * Opens an original outside the app (RG-45); null without a link to open: none, or one of any other
 * scheme than http and https (RG-02). `failed`: the last try did, said by `OpenFailure`.
 */
export function useOpenOriginal(url: string | null): {
  open: (() => void) | null;
  failed: boolean;
} {
  const [failed, setFailed] = useState(false);
  if (url === null || !isOpenable(url)) {
    return { open: null, failed: false };
  }
  const open = () => {
    setFailed(false);
    // The error is not kept: it can hold the URL (ADR-0027).
    Linking.openURL(url).catch(() => setFailed(true));
  };
  return { open, failed };
}

/** Under what was pressed: the original did not open. */
export function OpenFailure({ centred = false }: { centred?: boolean }) {
  return (
    <ThemedText
      color="danger"
      accessibilityRole="alert"
      style={centred ? styles.centred : undefined}
    >
      {originalTexts.failed}
    </ThemedText>
  );
}

/** « Ouvrir l'original » (RG-45); absent for any other scheme than http and https. */
export function OpenOriginal({ url }: { url: string }) {
  const theme = useTheme();
  const { open, failed } = useOpenOriginal(url);

  if (open === null) {
    return null;
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Button label={originalTexts.open} onPress={open} />
      {failed ? <OpenFailure centred /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centred: {
    textAlign: 'center',
  },
});
