import { StyleSheet, View } from 'react-native';

import { ProgressBar } from '@/ui/ProgressBar';

import { useLive, type Live } from './live';

type Props = {
  percent: Live<number>;
  /** Without a fiche there is nothing to read. */
  shown: boolean;
  colour: string;
  /** Under the native bar. */
  top: number;
};

/**
 * How far the fiche is read, laid over it under the native bar (E3). Not a sticky child: React
 * Native would stick it behind the native bar, whose height it does not know.
 */
export function ReadingProgress({ percent, shown, colour, top }: Props) {
  const now = useLive(percent);
  return (
    <View
      testID="fiche-progress"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      accessibilityValue={{ min: 0, max: 100, now }}
      pointerEvents="none"
      style={[styles.bar, { top }]}
    >
      {shown ? <ProgressBar percent={now} colour={colour} height="thinBar" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
