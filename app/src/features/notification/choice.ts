import { DEFAULT_CHOICE, HOUR_CHOICES, type MorningChoice } from './plan';

// The choice of the morning notification as this iPhone keeps it (morning-notification design D8):
// JSON in the settings file, never synced. No log in this module.

/** The raw value kept: null without one; a read that rejects is a file that cannot be read. */
export type MorningChoiceStore = {
  read: () => Promise<string | null>;
  write: (raw: string) => Promise<void>;
};

/** What a kept value says; anything missing, unparsable or not offered is the default. */
export function choiceOf(raw: string | null): MorningChoice {
  if (raw === null) {
    return DEFAULT_CHOICE;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === 'object' &&
      value !== null &&
      'on' in value &&
      'minutes' in value &&
      typeof value.on === 'boolean' &&
      typeof value.minutes === 'number' &&
      HOUR_CHOICES.includes(value.minutes)
    ) {
      return { on: value.on, minutes: value.minutes };
    }
  } catch {
    // Unparsable: the default, as without any value.
  }
  return DEFAULT_CHOICE;
}

/**
 * The choice kept; null when the file cannot be read: a passing failure must neither turn on a
 * notification the user turned off nor move it.
 */
export async function readChoice(store: MorningChoiceStore): Promise<MorningChoice | null> {
  try {
    return choiceOf(await store.read());
  } catch {
    return null;
  }
}

export function rawOf(choice: MorningChoice): string {
  return JSON.stringify({ on: choice.on, minutes: choice.minutes });
}
