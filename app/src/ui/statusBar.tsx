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
/** `holds`: it wins over those mounted since (`StatusBarHeld`). */
type Telling = { ground: Ground; holds: boolean };
type Told = readonly ({ id: string } & Telling)[];

const TellContext = createContext<(id: string, telling: Telling | null) => void>(() => undefined);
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
    (id: string, telling: Telling | null) =>
      setTold((before) => {
        if (telling === null) {
          return before.filter((one) => one.id !== id);
        }
        // One that changes its ground keeps its place.
        return before.some((one) => one.id === id)
          ? before.map((one) => (one.id === id ? { id, ...telling } : one))
          : [...before, { id, ...telling }];
      }),
    [],
  );
  const heard = told.find(({ holds }) => holds) ?? told.at(-1);
  return (
    <TellContext.Provider value={tell}>
      <GroundContext.Provider value={heard?.ground ?? null}>{children}</GroundContext.Provider>
    </TellContext.Provider>
  );
}

/**
 * Has the clock and the battery readable on that ground while it is mounted: the last one mounted
 * wins; once none is left, they are over the page. A screen of the tabs goes through `ScreenStatusBar`
 * (`@/features/navigation`), which knows when it is shown. Draws nothing.
 */
export function StatusBarOver({ ground }: { ground: Ground }) {
  useTelling(ground, false);
  return null;
}

/**
 * Keeps the colour the clock and the battery have as it is mounted, whatever screen comes or goes, until
 * it is gone: for what passes under them too fast. iOS fades from a colour to the other in 0.4 s
 * (`RNSScreenWindowTraits.mm`): there and back in less, they would be a grey that is read on nothing.
 * Draws nothing.
 */
export function StatusBarHeld() {
  const [ground] = useState(useGround());
  useTelling(ground, true);
  return null;
}

function useTelling(ground: Ground, holds: boolean): void {
  const id = useId();
  const tell = useContext(TellContext);
  useLayoutEffect(() => tell(id, { ground, holds }), [tell, id, ground, holds]);
  useLayoutEffect(() => () => tell(id, null), [tell, id]);
}

/** What is under the clock: what the screen seen tells, else the page. */
function useGround(): Ground {
  const { scheme } = useTheme();
  return useContext(GroundContext) ?? scheme;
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
  return statusBarOn(useGround());
}
