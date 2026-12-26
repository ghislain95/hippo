import type { Stack } from 'expo-router';
import { useNavigationState, useRoute } from 'expo-router/react-navigation';
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';

import { TabFocusContext } from '@/features/offline/tabFocus';
import { StatusBarOver } from '@/ui/statusBar';

type Listeners = NonNullable<ComponentProps<typeof Stack>['screenListeners']>;
/** The screen iOS is bringing to the top of a stack, and the one that was on top when it told so. */
type Coming = { key: string; top: string | undefined } | null;

const ComingContext = createContext<Coming>(null);

/**
 * Around the stack of a tab, which is given `listeners`: the screen iOS shows, from the start of its
 * movement. The state of the stack changes at the end only, and after a zoom iOS tells that end half a
 * second late: until then, the clock would be written for a ground that is no longer there.
 */
export function ComingScreen({ children }: { children: (listeners: Listeners) => ReactNode }) {
  const [coming, setComing] = useState<Coming>(null);
  const listeners = useMemo<Listeners>(
    () =>
      ({ navigation, route }) => {
        const comes = () => {
          const { routes, index } = navigation.getState();
          setComing({ key: route.key, top: routes[index]?.key });
        };
        return {
          transitionStart: ({ data }) => {
            if (!data.closing) {
              comes();
            }
          },
          // Let go too soon, the screen on top stays: iOS tells it alone, not the one that was coming.
          gestureCancel: comes,
        };
      },
    [],
  );
  const stack = useMemo(() => children(listeners), [children, listeners]);
  return <ComingContext.Provider value={coming}>{stack}</ComingContext.Provider>;
}

/** The ground this screen has under the clock (`ui/statusBar`), as long as iOS shows it, a sheet over it or not. */
export function ScreenStatusBar({ ground }: { ground: 'light' | 'dark' }) {
  const { key } = useRoute();
  const top = useNavigationState((state) => state.routes[state.index]?.key);
  const coming = useContext(ComingContext);
  const inShownTab = useContext(TabFocusContext);
  // Once another screen is on top, what was told before is over.
  const shown = coming !== null && coming.top === top ? coming.key : top;
  return inShownTab && shown === key ? <StatusBarOver ground={ground} /> : null;
}
