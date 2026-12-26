import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useSeen } from '@/features/navigation/useSeen';
import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useEdition, type ShownEdition } from '@/features/offline/useEditions';
import { firstEditionDay } from '@/ui/dates';
import { ClosingWatch } from '@/ui/motion/ClosingWatch';
import { Screen } from '@/ui/Screen';
import { useStackNavigation } from '@/ui/stackNavigation';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useWithoutTabs } from '@/ui/tabBar';
import { useNow } from '@/ui/useNow';

import { cardsHeld, cardsLeft } from './cardInFront';
import { cardsOf } from './cards';
import { storyKey, storyOfKey } from './navigation';
import { StoryCards, type Waiting } from './StoryCards';
import { editionTexts } from './texts';

type Props = {
  /** The day of the edition, from the route: it may be anything. */
  date: string;
  /** The event in the route (`storyKey`). */
  storyKey: string;
  /** Its cards grew from a line (`ui/zoom`). */
  zoomed: boolean;
};

/** Without cards, no item at the right of the bar: neither « 3 sur 9 » nor the stack's « Capturer » and « Réglages ». */
const NO_ITEM = () => [];

/**
 * The screen of an event (RG-122, RG-123, RG-133), pushed in the stack of the tab from its line: the
 * cards of the events of its edition, on the one the route names (`StoryCards`), or what there is to say
 * when the copy does not hold it. The cards change the event in the route in place: going back always
 * shows the edition.
 */
export function StoryScreen({ date, storyKey: key, zoomed }: Props) {
  /** It goes back to the list, which has its tabs. */
  const [closing, setClosing] = useState(false);
  // One reads here, whatever it then shows.
  useWithoutTabs(useSeen() && !closing);
  const now = useNow();
  const { value, unavailable, answered, settled } = useEdition(date);
  const gate = useCopyGate(unavailable);
  const shown = date < firstEditionDay(now) ? null : (value ?? null);
  const held = useCardsHeld(shown, key, settled);
  const waitingRef = useRef<Waiting>({ madeAt: '', keys: [] });
  useCardsTold(shown?.edition.made_at);

  const watch = zoomed ? <ClosingWatch onChange={setClosing} /> : null;
  if (gate === 'content' && answered && shown !== null && held !== null) {
    return (
      <>
        <StoryCards
          // Other cards are another screen: nothing moves under a finger.
          key={held.id}
          shown={shown}
          cards={held.keys}
          storyKey={key}
          settled={settled}
          again={held.again}
          openedOn={held.openedOn}
          waitingRef={waitingRef}
        />
        {watch}
      </>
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
      {watch}
    </>
  );
}

/**
 * Tells the list under the cards that they are about to leave, then that they have (`cardInFront`): by a
 * finger, iOS says it half a second late; by a button, they are gone at once. Not when they are made again:
 * the list still knows the line they grew from.
 */
function useCardsTold(madeAt: string | undefined): void {
  const navigation = useStackNavigation();
  useEffect(() => {
    if (madeAt === undefined) {
      return;
    }
    const stop = navigation.addListener('transitionStart', ({ data }) => {
      if (data.closing) {
        cardsHeld(madeAt);
      }
    });
    return () => {
      stop();
      cardsLeft(madeAt);
    };
  }, [madeAt, navigation]);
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
  /** The event the screen opened on; null once they are those of another edition. */
  openedOn: string | null;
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
  const openedOn =
    held === null
      ? key
      : held.from.edition.made_at === shown.edition.made_at
        ? held.openedOn
        : null;
  const made = { from: shown, settled, keys, id, again, openedOn };
  // Set while drawing, as React advises for a value that follows a prop.
  setHeld(made);
  return made;
}
