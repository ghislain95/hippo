import { StyleSheet, View } from 'react-native';

import { Chip } from '@/ui/Chip';
import { useTheme } from '@/ui/theme/useTheme';

import { STARTERS, starterLabel, type Starter } from './starters';
import { captureTexts } from './texts';

type Props = {
  disabled: boolean;
  /** `useStarter`. */
  onBegin: (starter: Starter) => void;
};

/**
 * The four starters of a capture note (RG-158), under its field: the note stays free. Never drawn for
 * what is private, which no AI reads (RG-12).
 */
export function StarterRow({ disabled, onBegin }: Props) {
  const theme = useTheme();
  return (
    <View style={[styles.starters, { columnGap: theme.spacing.sm }]}>
      {STARTERS.map((starter) => (
        <Chip
          key={starter}
          label={starterLabel(starter)}
          hint={captureTexts.starterHint}
          disabled={disabled}
          onPress={() => onBegin(starter)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  starters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
