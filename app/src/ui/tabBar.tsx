import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

const AskContext = createContext<(id: string, asks: boolean) => void>(() => undefined);
const HiddenContext = createContext(false);
const InsetContext = createContext(0);

/**
 * Where the tab bar is, told between the screens of the tabs and what is around them (glass-bars
 * design D1): a screen where one reads or sorts asks for its place (`useWithoutTabs`), the tabs and the
 * message of an action follow (`useTabsHidden`). Around the root stack.
 */
export function TabBarProvider({ children }: { children: ReactNode }) {
  // Outside a provider (a test of one component), the screen has no inset.
  const { bottom } = useContext(SafeAreaInsetsContext) ?? { bottom: 0 };
  /** The screens that ask, the one of each tab at most: a set, since one may ask before another leaves. */
  const [asking, setAsking] = useState<ReadonlySet<string>>(new Set());
  const ask = useCallback(
    (id: string, asks: boolean) =>
      setAsking((before) => {
        if (before.has(id) === asks) {
          return before;
        }
        const next = new Set(before);
        if (asks) {
          next.add(id);
        } else {
          next.delete(id);
        }
        return next;
      }),
    [],
  );
  return (
    <AskContext.Provider value={ask}>
      <InsetContext.Provider value={bottom}>
        <HiddenContext.Provider value={asking.size > 0}>{children}</HiddenContext.Provider>
      </InsetContext.Provider>
    </AskContext.Provider>
  );
}

/**
 * For a screen where one reads or sorts: the tabs leave while it is `seen` (`useSeen`, true behind a
 * sheet too) and come back with the screen one goes back to. In a layout effect: when such a screen
 * opens another, one withdraws and the other asks at once, and the tabs never show between them.
 */
export function useWithoutTabs(seen: boolean): void {
  const id = useId();
  const ask = useContext(AskContext);
  useLayoutEffect(() => {
    if (!seen) {
      return;
    }
    ask(id, true);
    return () => ask(id, false);
  }, [ask, id, seen]);
}

/** Whether the screen shown took the place of the tabs. */
export const useTabsHidden = (): boolean => useContext(HiddenContext);

/**
 * What iOS keeps at the bottom of a screen without tabs: the home indicator. For all that measures the
 * bottom of a screen that calls `useWithoutTabs`, where `useSafeAreaInsets` counts the tab bar until iOS
 * has hidden it, once the screen is already there: a bar would go down under the eyes.
 */
export const useBottomInset = (): number => useContext(InsetContext);
