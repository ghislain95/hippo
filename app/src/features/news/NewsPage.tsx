import type { ReactNode } from 'react';

import { Screen } from '@/ui/Screen';

import type { NewsChoices } from './choices';
import { NewsGate } from './NewsGate';
import { SendingNotice } from './SendingNotice';

type Props = {
  testID: string;
  children: (choices: NewsChoices, editable: boolean) => ReactNode;
};

/** A screen of « Ta veille » in the tab: its choices, or why there are none. */
export function NewsPage({ testID, children }: Props) {
  return (
    <>
      <Screen testID={testID}>
        <NewsGate>{children}</NewsGate>
      </Screen>
      <SendingNotice />
    </>
  );
}
