import { View } from 'react-native';

import { EntranceScope } from '@/ui/motion/EntranceScope';
import { useTheme } from '@/ui/theme/useTheme';

import { EndTexts, type EndProps } from './EndTexts';
import { useCelebration } from './useCelebration';

/** The last page at the accessibility text sizes: its texts alone, in the page. */
export function LastPage({
  takesFocus,
  ending,
  onEnding,
  ...texts
}: EndProps & { takesFocus: boolean }) {
  const { spacing } = useTheme();
  const celebrates = useCelebration({ reached: takesFocus, up: true, ending, onEnding });
  return (
    <EntranceScope plays={celebrates}>
      <View style={{ paddingTop: spacing.xl }}>
        <EndTexts {...texts} takesFocus={takesFocus} />
      </View>
    </EntranceScope>
  );
}
