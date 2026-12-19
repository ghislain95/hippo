import type { ReactNode } from 'react';

import { Screen } from '@/ui/Screen';

import type { NewsChoices } from './choices';
import { NewsGate } from './NewsGate';
import { NoticeBar } from './NoticeBar';
import { useReadOnReturn } from './useReadOnReturn';

type Props = {
  testID: string;
  children: (choices: NewsChoices, editable: boolean) => ReactNode;
  /** Shown whatever the server answers (`NewsGate`). */
  always?: ReactNode;
};

/** A screen of « Ta veille » in the tab: its choices, or why there are none. */
export function NewsPage({ testID, children, always }: Props) {
  useReadOnReturn();
  return (
    <>
      <Screen testID={testID}>
        <NewsGate always={always}>{children}</NewsGate>
      </Screen>
      <NoticeBar />
    </>
  );
}
