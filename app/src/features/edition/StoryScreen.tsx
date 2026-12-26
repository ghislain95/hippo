import { Stack } from 'expo-router';
import { useRef, useState } from 'react';

import { useSeen } from '@/features/navigation/useSeen';
import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useEdition, type ShownEdition } from '@/features/offline/useEditions';
import { firstEditionDay } from '@/ui/dates';
import { Screen } from '@/ui/Screen';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useWithoutTabs } from '@/ui/tabBar';
import { useNow } from '@/ui/useNow';

import { cardsOf } from './cards';
import { storyKey, storyOfKey } from './navigation';
import { StoryCards, type Waiting } from './StoryCards';
import { editionTexts } from './texts';

type Props = {
  /** The day of the edition, from the route: it may be anything. */
  date: string;
  /** The event in the route (`storyKey`). */
  storyKey: string;
};

/** No item at the right of the bar: neither the envelope nor the stack's « Capturer » and « Réglages ». */
const NO_ITEM = () => [];

/**
 * The screen of an event (RG-122, RG-123, RG-133), pushed in the stack of the tab from its line: the
 * cards of the events of its edition, on the one the route names (`StoryCards`), or what there is to say
 * when the copy does not hold it. The cards change the event in the route in place: going back always
 * shows the edition.
 */
export function StoryScreen({ date, storyKey: key }: Props) {
  // One reads here, whatever it then shows.
  useWithoutTabs(useSeen());
  const now = useNow();
  const { value, unavailable, answered, settled } = useEdition(date);
  const gate = useCopyGate(unavailable);
  const shown = date < firstEditionDay(now) ? null : (value ?? null);
  const held = useCardsHeld(shown, key, settled);
  const waitingRef = useRef<Waiting>({ madeAt: '', keys: [] });

  if (gate === 'content' && answered && shown !== null && held !== null) {
    return (
      <StoryCards
        // Other cards are another screen: nothing moves under a finger.
        key={held.id}
        shown={shown}
        cards={held.keys}
        storyKey={key}
        settled={settled}
        again={held.again}
        waitingRef={waitingRef}
      />
    );
  }
  return (
    <>
      <Stack.Screen options={{ unstable_headerRightItems: NO_ITEM }} />
      <Screen testID="story-screen">
        {gate !== 'content' ? (
          <CopyGate gate={gate} />
        ) : answered ? (
          <StateMessage icon={stateIcons.gone} title={editionTexts.gone} />
        ) : null}
      </Screen>
    </>
  );
}

type Held = {
  /** What they were made from. */
  from: ShownEdition;
  /** Made on the latest copy: they no longer change. */
  settled: boolean;
  keys: readonly string[];
  /** The edition and its cards: others have another one. */
  id: string;
  /** Others were there before them. */
  again: boolean;
};

/**
 * The events that have a card (news-cards design D4), as `storyKey` names them: those of the edition
 * when it is first read, whatever is dismissed after. Made again with another edition, or for a link to
 * an event they do not hold. Null when the edition does not hold the event of the route.
 */
function useCardsHeld(shown: ShownEdition | null, key: string, settled: boolean): Held | null {
  const [held, setHeld] = useState<Held | null>(null);
  const opened = shown === null ? null : storyOfKey(shown.edition, key);
  if (shown === null || opened === null) {
    return null;
  }
  const same =
    held !== null &&
    held.from.edition.made_at === shown.edition.made_at &&
    held.keys.includes(key) &&
    (held.settled || (!settled && held.from === shown));
  if (same) {
    return held;
  }
  const keys = cardsOf(shown.edition, shown.states, opened).map((one) =>
    storyKey(shown.edition, one),
  );
  const id = `${shown.edition.made_at} ${keys.join(' ')}`;
  const again = held !== null && (held.again || held.id !== id);
  const made = { from: shown, settled, keys, id, again };
  // Set while drawing, as React advises for a value that follows a prop.
  setHeld(made);
  return made;
}
