import { Stack } from 'expo-router';
import { useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useEdition } from '@/features/offline/useEditions';
import { firstEditionDay, formatDateAlone } from '@/ui/dates';
import { RevealScope } from '@/ui/motion/Reveal';
import { Screen } from '@/ui/Screen';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useBring } from '@/ui/useBring';
import { useNow } from '@/ui/useNow';
import { useStillWhileOpening } from '@/ui/useStillWhileOpening';
import { ClosesFromEdge } from '@/ui/zoom';

import { EditionView } from './EditionView';
import { EmptyEdition } from './EmptyEdition';
import { eventsOf } from './stories';
import { editionTexts, morningTexts } from './texts';
import { useListIsBack } from './useListIsBack';
import { usePastScroll } from './usePastScroll';

/**
 * A previous morning (RG-124), shown as in Aujourd'hui but for « J'ai terminé »; `date` comes from
 * the route and may be anything. One out of its seven days is gone, even before it leaves the copy.
 */
export function PastEditionScreen({ date }: { date: string }) {
  const now = useNow();
  // An event touched is read before its card covers the page.
  const { value, unavailable, answered } = useStillWhileOpening(useEdition(date));
  const gate = useCopyGate(unavailable);
  const shown = date < firstEditionDay(now) ? null : value;
  const edition = shown?.edition;
  const screen = useRef<ScrollViewInstance>(null);
  const { reveals, screen: scrolled } = usePastScroll();
  const bring = useBring(screen, reveals.settle);
  useListIsBack(edition?.made_at);

  return (
    <>
      <Stack.Screen options={{ title: formatDateAlone(date) ?? 'Édition' }} />
      <RevealScope value={reveals}>
        <Screen ref={screen} testID="past-edition-screen" {...scrolled}>
          {gate !== 'content' ? (
            <CopyGate gate={gate} />
          ) : !answered ? null : edition == null ? (
            <StateMessage icon={stateIcons.gone} title={editionTexts.gone} />
          ) : eventsOf(edition) === 0 ? (
            <EmptyEdition edition={edition} />
          ) : (
            <EditionView
              key={edition.made_at}
              edition={edition}
              states={shown?.states ?? {}}
              title={null}
              end={morningTexts.yesterday.end}
              next={null}
              bring={bring}
            />
          )}
        </Screen>
      </RevealScope>
      {/* Its lines swipe, to the right too: iOS would take the finger to close it. */}
      <ClosesFromEdge />
    </>
  );
}
