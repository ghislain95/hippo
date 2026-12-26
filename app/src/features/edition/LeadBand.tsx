import { StyleSheet, View } from 'react-native';

import { DECORATION } from '@/ui/art/decoration';
import { InkPattern } from '@/ui/art/InkPattern';
import { useTheme } from '@/ui/theme/useTheme';

import { CURVES_RATIO, NEWS_HEAD, ON_HEAD } from './cardLook';

/**
 * The band above the event that leads « Actualités » (today-scene design D10): an edition has no
 * picture, and none is asked for. Ivory on ink in both themes: on the teal of what has no category, it
 * would repeat the sea above. Its curves are drawn from `id`, as on its card. It says nothing.
 */
export function LeadBand({ id }: { id: string }) {
  const theme = useTheme();
  return (
    <View
      testID="lead-band"
      {...DECORATION}
      style={[styles.band, { borderRadius: theme.radius.card, backgroundColor: NEWS_HEAD }]}
    >
      <InkPattern id={id} on={ON_HEAD} scale={1} />
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    aspectRatio: CURVES_RATIO,
    overflow: 'hidden',
  },
});
