import { Stack } from 'expo-router';

import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useEdition } from '@/features/offline/useEditions';
import { firstEditionDay, formatDateAlone } from '@/ui/dates';
import { Screen } from '@/ui/Screen';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useNow } from '@/ui/useNow';

import { EditionView } from './EditionView';
import { EmptyEdition } from './EmptyEdition';
import { eventsOf } from './stories';
import { editionTexts, morningTexts } from './texts';

/**
 * A previous morning (RG-124), shown as in Aujourd'hui but for « J'ai terminé »; `date` comes from
 * the route and may be anything. One out of its seven days is gone, even before it leaves the copy.
 */
export function PastEditionScreen({ date }: { date: string }) {
  const now = useNow();
  const { value, unavailable, answered } = useEdition(date);
  const gate = useCopyGate(unavailable);
  const shown = date < firstEditionDay(now) ? null : value;
  const edition = shown?.edition;

  return (
    <>
      <Stack.Screen options={{ title: formatDateAlone(date) ?? 'Édition' }} />
      <Screen testID="past-edition-screen">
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
          />
        )}
      </Screen>
    </>
  );
}
