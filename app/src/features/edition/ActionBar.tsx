import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { BarAction } from '@/ui/glass/BarAction';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { Glass } from '@/ui/glass/Glass';
import { useBarControlSize } from '@/ui/glass/measures';
import { tick } from '@/ui/haptics';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { UNDO_AFTER_MS, useToastRoom } from '@/ui/Toast';

import type { CardAction, CardPlace } from './cardActions';
import type { StoryActions } from './useStoryActions';

type Props = {
  /** The event in front (`storyKey`). */
  storyKey: string;
  /** Its places, in order (`cardActions`). */
  actions: readonly CardAction[];
  run: StoryActions['run'];
  /** The next card is on its way, after « Pas pour moi »: nothing answers until it has stopped. */
  waits?: boolean;
  /** Down, under the last card, which has nothing to keep. */
  gone?: boolean;
  /** Its screen is the one shown (`useSeen`): a message then stands above the bar. */
  seen: boolean;
  /** Its height (`useBarHeight`): the screen leaves as much free under its content. */
  height: number;
  onHeight: (height: number) => void;
};

/**
 * The actions of the event in front (RG-122, news-cards design D7): in one pill of glass that floats at
 * the bottom of its screen; at the accessibility text sizes, where four words do not hold, one button
 * under the other, for the end of its card. The bar decides nothing: what cannot be done says why.
 */
export function ActionBar({
  storyKey,
  actions,
  run,
  waits = false,
  gone = false,
  seen,
  height,
  onHeight,
}: Props) {
  const large = useAccessibilityTextSize();
  const radius = useBarControlSize() / 2;
  const { press, counts } = useActing({ storyKey, run, waits });
  useToastRoom(seen && !gone && !large ? height : 0);

  if (large) {
    return (
      <View>
        {actions.map((one) => (
          <Button
            key={one.place}
            kind="secondary"
            icon={one.icon}
            label={one.word}
            colour={one.colour}
            selected={one.done}
            accessibilityLabel={one.label}
            accessibilityHint={one.hint}
            onPress={() => void press(one)}
          />
        ))}
      </View>
    );
  }
  return (
    <FloatingBar testID="action-bar" onHeight={onHeight} gone={gone}>
      <Glass radius={radius} style={styles.bar}>
        {actions.map((one) => (
          <BarAction
            key={one.place}
            icon={one.icon}
            word={one.word}
            colour={one.colour}
            done={one.done}
            label={one.label}
            hint={one.hint}
            count={counts[one.place] ?? 0}
            onPress={() => void press(one)}
          />
        ))}
      </Glass>
    </FloatingBar>
  );
}

/**
 * What a touch does: the action, then one vibration and the swelling of its icon once it is done. A
 * touch that follows closely does nothing: the second of a double touch would undo the first, or act on
 * the next event.
 */
function useActing({ storyKey, run, waits }: Pick<Props, 'storyKey' | 'run' | 'waits'>) {
  /** How many times each place was done here. */
  const [counts, setCounts] = useState<Partial<Record<CardPlace, number>>>({});
  /** Until when no touch answers. Not a state: the second may come before the next drawing. */
  const free = useRef(0);
  /** Null once the bar has left. */
  const inFront = useRef<string | null>(null);
  useEffect(() => {
    inFront.current = storyKey;
    return () => {
      inFront.current = null;
    };
  }, [storyKey]);

  const press = async ({ place, action }: CardAction) => {
    if (action === null || waits || Date.now() < free.current) {
      return;
    }
    if (action.reason === null) {
      free.current = Date.now() + UNDO_AFTER_MS;
    }
    // « Non lue » is said by its state, as the unread mark of Mail.
    const done = await run(action, { quiet: place === 'unread' });
    // An answer may come once another event is in front, or none: nothing there was done.
    if (!done || inFront.current !== storyKey) {
      return;
    }
    free.current = Date.now() + UNDO_AFTER_MS;
    tick();
    setCounts((before) => ({ ...before, [place]: (before[place] ?? 0) + 1 }));
  };
  return { press, counts };
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'stretch',
    flex: 1,
    flexDirection: 'row',
  },
});
