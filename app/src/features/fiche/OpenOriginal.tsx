import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Button } from '@/ui/Button';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  url: string;
};

/** The only schemes ever opened (RG-02). */
const OPENABLE = /^https?:\/\//i;

/** Opens the original outside the app (RG-45); absent for any other scheme than http and https. */
export function OpenOriginal({ url }: Props) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);

  if (!OPENABLE.test(url)) {
    return null;
  }
  const open = () => {
    setFailed(false);
    // The error is not kept: it can hold the URL (ADR-0027).
    Linking.openURL(url).catch(() => setFailed(true));
  };
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Button label="Ouvrir l'original" onPress={open} />
      {failed ? (
        <ThemedText color="danger" accessibilityRole="alert" style={{ textAlign: 'center' }}>
          Impossible d&apos;ouvrir l&apos;original.
        </ThemedText>
      ) : null}
    </View>
  );
}
