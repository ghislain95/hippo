import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { StatusBar } from 'react-native';

import { useTheme } from './theme/useTheme';

/** What is under the clock: a dark ground, or a light one. */
type Ground = 'light' | 'dark';
type Told = readonly { id: string; ground: Ground }[];

const TellContext = createContext<(id: string, ground: Ground | null) => void>(() => undefined);
const GroundContext = createContext<Ground | null>(null);

/**
 * What the status bar is over, told by the screens of the tabs to the one screen iOS asks for its
 * colour. With `react-native-screens`, that is the screen on top of the root stack: never `StatusBar`
 * of React Native, which counts in a `Modal` only (`ModalStatusBar`), nor a screen inside the native
 * tabs, which do not pass the question on. Around the root stack.
 */
export function StatusBarProvider({ children }: { children: ReactNode }) {
  const [told, setTold] = useState<Told>([]);
  const tell = useCallback(
    (id: string, ground: Ground | null) =>
      setTold((before) => {
        if (ground === null) {
          return before.filter((one) => one.id !== id);
        }
        // One that changes its ground keeps its place.
        return before.some((one) => one.id === id)
          ? before.map((one) => (one.id === id ? { id, ground } : one))
          : [...before, { id, ground }];
      }),
    [],
  );
  return (
    <TellContext.Provider value={tell}>
      <GroundContext.Provider value={told.at(-1)?.ground ?? null}>
        {children}
      </GroundContext.Provider>
    </TellContext.Provider>
  );
}

/**
 * Has the clock and the battery readable on that ground while it is mounted: the last one mounted
 * wins; once none is left, they are over the page. A screen of the tabs goes through `ScreenStatusBar`
 * (`@/features/navigation`), which knows when it is shown. Draws nothing.
 */
export function StatusBarOver({ ground }: { ground: Ground }) {
  const id = useId();
  const tell = useContext(TellContext);
  useLayoutEffect(() => tell(id, ground), [tell, id, ground]);
  useLayoutEffect(() => () => tell(id, null), [tell, id]);
  return null;
}

/**
 * In a `Modal` of React Native over the whole screen, whose ground is the page: iOS asks the `Modal`,
 * which would keep the colour it opened with when the theme changes.
 */
export function ModalStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />;
}

/** The same objects each time: a new one would draw the root stack again. */
const options = {
  light: { statusBarStyle: 'dark' },
  dark: { statusBarStyle: 'light' },
} as const;

/** The option of a screen of the root stack, the only ones iOS asks: light on a dark ground. */
export const statusBarOn = (ground: Ground) => options[ground];

/** That option for the tabs: what the screen seen has under its clock, else the page. */
export function useTabsStatusBar(): ReturnType<typeof statusBarOn> {
  const { scheme } = useTheme();
  return statusBarOn(useContext(GroundContext) ?? scheme);
}
