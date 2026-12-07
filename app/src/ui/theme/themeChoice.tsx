import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Appearance } from 'react-native';

/** The theme chosen in Réglages: iOS's appearance, or one forced over it (settings design D1). */
export type ThemeChoice = 'auto' | 'light' | 'dark';

/** Where the choice is kept across launches: a raw value, read back as it was written. */
export type ThemeChoiceStore = {
  read(): Promise<string | null>;
  write(choice: ThemeChoice): Promise<void>;
};

type ThemeChoiceValue = {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
};

// Outside the provider (a component rendered alone in a test): iOS's appearance, unchangeable.
const ThemeChoiceContext = createContext<ThemeChoiceValue>({
  choice: 'auto',
  setChoice: () => undefined,
});

/** A stored value outside the three choices, or none, is « Automatique ». */
export function parseThemeChoice(raw: string | null): ThemeChoice {
  return raw === 'light' || raw === 'dark' ? raw : 'auto';
}

/**
 * Tells iOS what to draw itself (native bars, sheets, alerts, the share sheet): `unspecified`
 * removes the override (react-native 0.88 `Appearance.setColorScheme`).
 */
function applyToIos(choice: ThemeChoice): void {
  Appearance.setColorScheme(choice === 'auto' ? 'unspecified' : choice);
}

type Props = {
  store: ThemeChoiceStore;
  children: ReactNode;
};

/**
 * Reads the stored choice once and applies it before drawing anything, so that the first screen
 * is drawn in its theme; a read that fails counts as « Automatique ».
 */
export function ThemeChoiceProvider({ store, children }: Props) {
  const [choice, setState] = useState<ThemeChoice | null>(null);

  useEffect(() => {
    let mounted = true;
    void store
      .read()
      .then(parseThemeChoice, () => 'auto' as const)
      .then((read) => {
        if (mounted) {
          applyToIos(read);
          setState(read);
        }
      });
    return () => {
      mounted = false;
    };
  }, [store]);

  const setChoice = useCallback(
    (next: ThemeChoice) => {
      setState(next);
      applyToIos(next);
      // A failed write keeps the choice for the session; it is « Automatique » at the next launch.
      void store.write(next).catch(() => undefined);
    },
    [store],
  );

  const value = useMemo(
    () => (choice === null ? null : { choice, setChoice }),
    [choice, setChoice],
  );
  if (value === null) {
    return null;
  }
  return <ThemeChoiceContext.Provider value={value}>{children}</ThemeChoiceContext.Provider>;
}

/** The theme chosen in Réglages, and the way to change it. */
export function useThemeChoice(): ThemeChoiceValue {
  return useContext(ThemeChoiceContext);
}
