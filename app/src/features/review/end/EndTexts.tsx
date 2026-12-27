import { View } from 'react-native';

import { ON_WATER } from '@/features/today/scene/moments';
import { Button } from '@/ui/Button';
import { Entrance } from '@/ui/motion/Entrance';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { useFocusWhen } from '@/ui/useFocusWhen';

import { deckTexts, DONE_HELP, untreatedText } from '../texts';

export type EndProps = {
  /** In place of the items, when the review has none. */
  nothing: string | null;
  /** How many proposals were not treated. */
  untreated: number;
  /** A write waits, or the review is completed: « Terminer la revue » does nothing. */
  pending: boolean;
  /** The last page was shown before: it does not enter again. */
  ended: boolean;
  onEnd: () => void;
  onFinish: () => void;
};

type Props = Pick<EndProps, 'nothing' | 'untreated' | 'pending' | 'onFinish'> & {
  /** It just took the place of a card: VoiceOver goes to its title. */
  takesFocus: boolean;
  /** On the water of the night: ivory, in the middle. */
  onWater?: boolean;
};

/** After the last card: what is left, and « Terminer la revue ». */
export function EndTexts({
  nothing,
  untreated,
  pending,
  onFinish,
  takesFocus,
  onWater = false,
}: Props) {
  const theme = useTheme();
  const title = useFocusWhen(takesFocus);
  const left = untreatedText(untreated);
  const written = onWater ? ({ color: ON_WATER, textAlign: 'center' } as const) : null;
  const parts = [
    <View
      key="title"
      ref={title}
      accessible
      accessibilityRole="header"
      accessibilityLabel={deckTexts.end}
    >
      <Title size="heading" style={written}>
        {deckTexts.end}
      </Title>
    </View>,
    nothing === null ? null : (
      <ThemedText key="nothing" color="textMuted" style={written}>
        {nothing}
      </ThemedText>
    ),
    left === null ? null : (
      <ThemedText key="left" style={written}>
        {left}
      </ThemedText>
    ),
    <ThemedText key="help" color="textMuted" style={written}>
      {DONE_HELP}
    </ThemedText>,
    <Button
      key="finish"
      label={deckTexts.finish}
      disabled={pending}
      onPress={onFinish}
      ground={onWater ? 'dark' : undefined}
    />,
  ].filter((part) => part !== null);
  return (
    <View style={{ gap: theme.spacing.md }}>
      {parts.map((part, order) => (
        <Entrance key={part.key} testID={`end:${part.key}`} order={order}>
          {part}
        </Entrance>
      ))}
    </View>
  );
}
