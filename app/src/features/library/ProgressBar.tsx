import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  percent: number;
  colour: string;
  height: 'bar' | 'thinBar';
};

/** A reading progress, decorative: the percentage is written beside it. Its track is visible. */
export function ProgressBar({ percent, colour, height }: Props) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.track,
        {
          height: theme.sizes[height],
          borderRadius: height === 'bar' ? theme.radius.pill : 0,
          backgroundColor: theme.colors.border,
        },
      ]}
    >
      <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colour }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});
