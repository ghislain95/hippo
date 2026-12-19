import { appEngine } from '@/features/offline/appEngine';
import type { StoredEdition } from '@/features/offline/editions';
import { createMorningChoiceStore } from '@/features/settings/deviceSettings';

import { keepMorningTask } from './backgroundTask';
import { readChoice, type MorningChoiceStore } from './choice';
import { readPermission, replaceAll } from './notifier';
import { morningsAfter, notificationsOf } from './plan';

// The planning of the morning notifications (morning-notification design D6): one at a time, the
// app and its background task sharing it. No log in this module.

let store: MorningChoiceStore | null = null;

/** The store of this iPhone's choice, opened once. */
export function morningStore(): MorningChoiceStore {
  store ??= createMorningChoiceStore();
  return store;
}

let running: Promise<void> | null = null;
let pending: Promise<void> | null = null;

/**
 * Plans the notifications again from the choice, the permission and the copy. A planning asked
 * while one runs starts once it ends, and the plannings asked meanwhile are that one: the last
 * choice always wins. Never rejects.
 */
export function replanMornings(): Promise<void> {
  if (running === null) {
    running = planOnce()
      .catch(() => undefined)
      .finally(() => {
        running = null;
      });
    return running;
  }
  pending ??= running.then(() => {
    pending = null;
    return replanMornings();
  });
  return pending;
}

async function planOnce(): Promise<void> {
  const choice = await readChoice(morningStore());
  if (choice === null) {
    // The file cannot be read: what was planned stays.
    return;
  }
  const on = choice.on && (await readPermission()) === 'granted';
  try {
    await replaceAll(on ? await plannedFor(choice.minutes) : []);
  } finally {
    // The task only brings the numbers: iOS refusing it never stops the notifications, and a
    // refusal is asked again at the next planning.
    await keepMorningTask(on).catch(() => undefined);
  }
}

/**
 * The notifications at `minutes`, from the copy of the app's engine: the one `SyncProvider` holds,
 * and the background task syncs (design D5).
 */
async function plannedFor(minutes: number) {
  const engine = appEngine();
  const mornings = morningsAfter(Date.now(), minutes);
  const held = new Map<string, StoredEdition>();
  for (const day of new Set(mornings.map((morning) => morning.day))) {
    const shown = await engine.shownEdition(day);
    if (shown !== null) {
      held.set(day, shown);
    }
  }
  return notificationsOf(mornings, held);
}
