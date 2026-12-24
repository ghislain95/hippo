import { StyleSheet, View } from 'react-native';

import { DECORATION } from '@/ui/art/decoration';
import { InkPattern } from '@/ui/art/InkPattern';
import tokens from '@/ui/theme/tokens.json';
import { useTheme } from '@/ui/theme/useTheme';

/** Twice and a half as wide as tall: the band of a fiche without cover. */
const RATIO = 5 / 2;

/** Ivory on ink in both themes: on the teal of what has no category, it would repeat the sea above. */
const GROUND = tokens.colors.light.text;
const CURVES = tokens.colors.dark.text;

/**
 * The band above the event that leads « Actualités » (today-scene design D10): an edition has no
 * picture, and none is asked for. Its curves are drawn from `id`. It says nothing.
 */
export function LeadBand({ id }: { id: string }) {
  const theme = useTheme();
  return (
    <View
      testID="lead-band"
      {...DECORATION}
      style={[styles.band, { borderRadius: theme.radius.card, backgroundColor: GROUND }]}
    >
      <InkPattern id={id} on={CURVES} scale={1} />
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    aspectRatio: RATIO,
    overflow: 'hidden',
  },
});
