// The theme choice's store in memory, in place of expo-sqlite's key-value file (settings design
// D2): `renderApp` hands it to the app, and resets it unless a test relaunches the app with
// `keepThemeChoice`; `tearDown` resets it after each test. Imported by tests only.
import type { ThemeChoice, ThemeChoiceStore } from '@/ui/theme/themeChoice';

export class MemoryThemeChoiceStore implements ThemeChoiceStore {
  /** The raw value kept, as the file would hold it. */
  value: string | null = null;
  /** When set, every read rejects with it: a file that cannot be read. */
  readError: Error | null = null;
  /** The choices written, in order. */
  readonly writes: ThemeChoice[] = [];

  private gate: Promise<void> | null = null;
  private open: () => void = () => undefined;

  /** Holds the reads until `release`. */
  hold(): void {
    this.gate = new Promise((resolve) => {
      this.open = resolve;
    });
  }

  release(): void {
    this.gate = null;
    this.open();
  }

  async read(): Promise<string | null> {
    await this.gate;
    if (this.readError !== null) {
      throw this.readError;
    }
    return this.value;
  }

  async write(choice: ThemeChoice): Promise<void> {
    this.writes.push(choice);
    this.value = choice;
  }
}

/** The store the app is given: one per launch, or the same across a relaunch. */
export const themeChoiceMemory = { store: new MemoryThemeChoiceStore() };

/** A new store, holding `preset`: a raw value, or an error for a file that cannot be read. */
export function resetThemeChoice(preset: string | Error | null = null): MemoryThemeChoiceStore {
  const store = new MemoryThemeChoiceStore();
  if (preset instanceof Error) {
    store.readError = preset;
  } else {
    store.value = preset;
  }
  themeChoiceMemory.store = store;
  return store;
}
