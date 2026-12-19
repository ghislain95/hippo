// The morning notification's choice in memory, in place of expo-sqlite's key-value file
// (morning-notification design D8, D12): `renderApp` resets it unless a test relaunches the app.
// The app keeps the store it got once (`replan.morningStore`): it is handed a stable one, which
// reads the memory of the running test. Imported by tests only.
import type { MorningChoiceStore } from '@/features/notification/choice';

export class MemoryMorningChoiceStore implements MorningChoiceStore {
  /** The raw value kept, as the file would hold it. */
  value: string | null = null;
  /** When set, every read rejects with it: a file that cannot be read. */
  readError: Error | null = null;
  /** When set, every write rejects with it: a file that cannot be written. */
  writeError: Error | null = null;
  /** The raw values written, in order. */
  readonly writes: string[] = [];

  async read(): Promise<string | null> {
    if (this.readError !== null) {
      throw this.readError;
    }
    return this.value;
  }

  async write(raw: string): Promise<void> {
    if (this.writeError !== null) {
      throw this.writeError;
    }
    this.writes.push(raw);
    this.value = raw;
  }
}

const memory = { current: new MemoryMorningChoiceStore() };

/** The store the app is handed: always the memory of the running test. */
export const stableMorningStore: MorningChoiceStore = {
  read: () => memory.current.read(),
  write: (raw) => memory.current.write(raw),
};

/** A new memory holding `value` (an error: a file that cannot be read). */
export function resetMorningChoice(value: string | Error | null): MemoryMorningChoiceStore {
  memory.current = new MemoryMorningChoiceStore();
  if (value instanceof Error) {
    memory.current.readError = value;
  } else {
    memory.current.value = value;
  }
  return memory.current;
}

/** The memory of the running test. */
export function currentMorningChoice(): MemoryMorningChoiceStore {
  return memory.current;
}
