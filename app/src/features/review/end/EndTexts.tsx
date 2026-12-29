import { View } from 'react-native';

import { ON_WATER } from '@/features/today/scene/moments';
import { Button } from '@/ui/Button';
import { Entrance } from '@/ui/motion/Entrance';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { useFocusWhen } from '@/ui/useFocusWhen';

import {
  deckTexts,
  DONE_HELP,
  untreatedText,
  waitingHelp,
  waitingTexts,
  waitingTitle,
} from '../texts';
import type { Ending } from './useCelebration';

export type EndProps = {
  /** In place of the items, when the review has none. */
  nothing: string | null;
  /** How many cards were laid aside: they are to see again. */
  waiting: number;
  /** How many proposals were not treated. */
  untreated: number;
  /** A write waits, or the review is completed: « Terminer la revue » does nothing. */
  pending: boolean;
  /** What was seen of the last page before: once seen, it does not enter again. */
  ending: Ending;
  onEnding: (ending: Ending) => void;
  onFinish: () => void;
  /** Leaves the review as it is, for the cards laid aside. */
  onKeep: () => void;
};

type Props = Pick<
  EndProps,
  'nothing' | 'waiting' | 'untreated' | 'pending' | 'onFinish' | 'onKeep'
> & {
  /** It just took the place of a card: VoiceOver goes to its title. */
  takesFocus: boolean;
  /** On the water of the night: ivory, in the middle. */
  onWater?: boolean;
};

/**
 * After the last card: what is left, and « Terminer la revue ». With cards laid aside, what becomes of them,
 * « Garder pour demain », then « Terminer quand même » (review-later design D7).
 */
export function EndTexts({
  nothing,
  waiting,
  untreated,
  pending,
  onFinish,
  onKeep,
  takesFocus,
  onWater = false,
}: Props) {
  const theme = useTheme();
  const title = useFocusWhen(takesFocus);
  const left = untreatedText(untreated);
  const waits = waiting > 0;
  const name = waits ? waitingTitle(waiting) : deckTexts.end;
  const ground = onWater ? 'dark' : undefined;
  const written = onWater ? ({ color: ON_WATER, textAlign: 'center' } as const) : null;
  const parts = [
    <View key="title" ref={title} accessible accessibilityRole="header" accessibilityLabel={name}>
      <Title size="heading" style={written}>
        {name}
      </Title>
    </View>,
    nothing === null ? null : (
      <ThemedText key="nothing" color="textMuted" style={written}>
        {nothing}
      </ThemedText>
    ),
    waits ? (
      <ThemedText key="waiting" style={written}>
        {waitingHelp(waiting)}
      </ThemedText>
    ) : null,
    left === null ? null : (
      <ThemedText key="left" style={written}>
        {left}
      </ThemedText>
    ),
    waits ? (
      <Button key="keep" label={waitingTexts.keep} onPress={onKeep} ground={ground} />
    ) : (
      <ThemedText key="help" color="textMuted" style={written}>
        {DONE_HELP}
      </ThemedText>
    ),
    <Button
      key="finish"
      label={waits ? waitingTexts.finish : deckTexts.finish}
      kind={waits ? 'secondary' : 'primary'}
      disabled={pending}
      onPress={onFinish}
      ground={ground}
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
