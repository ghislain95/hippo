import { useRouter } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { SyncContext } from '@/features/offline/useSyncState';

import { rawOf, readChoice } from './choice';
import { askPermission, onTouch, readPermission, showWhileOpen, type Permission } from './notifier';
import { DEFAULT_CHOICE, type MorningChoice } from './plan';
import { morningStore, replanMornings } from './replan';

export type MorningNotification = {
  /** The choice kept; null until read. */
  choice: MorningChoice | null;
  /** What iOS allows; null until read. */
  permission: Permission | null;
  /** Turns the notification on or off, asking iOS when it never was. */
  turn: (on: boolean) => Promise<void>;
  /** Keeps the hour, in minutes since midnight. */
  setHour: (minutes: number) => Promise<void>;
};

let asking: Promise<Permission> | null = null;

/** Asks iOS once at a time: the mount and a return to the foreground may both want to. */
function askOnce(): Promise<Permission> {
  asking ??= askPermission().finally(() => {
    asking = null;
  });
  return asking;
}

/**
 * Asks iOS when it never was, and only while the app is shown (design D7): an app started by iOS
 * in the background asks at its first opening.
 */
async function askWhenShown(read: Permission): Promise<Permission> {
  return read === 'undetermined' && AppState.currentState === 'active' ? askOnce() : read;
}

/**
 * What iOS allows, asked when it never was; a failure of iOS to answer reads as never asked, so
 * that the switch stays usable and the next opening asks again.
 */
async function permissionNow(): Promise<Permission> {
  try {
    return await askWhenShown(await readPermission());
  } catch {
    return 'undetermined';
  }
}

const MorningContext = createContext<MorningNotification | null>(null);

/** The morning notification's state, for Réglages and its hour sheet. */
export function useMorningNotification(): MorningNotification {
  const state = useContext(MorningContext);
  if (state === null) {
    throw new Error('The morning notification is read inside MorningNotifications only');
  }
  return state;
}

type Props = { children: ReactNode };

/**
 * The morning notification of the running app (RG-135, morning-notification design D6, D7, D10):
 * at its mount, asks iOS when it never was, then plans; plans again after each change of the copy,
 * on each return to the foreground (the permission read again) and after each change of the
 * choice; a touch on a notification shows Aujourd'hui. Mounted under SyncProvider.
 */
export function MorningNotifications({ children }: Props) {
  const engine = useContext(SyncContext);
  const router = useRouter();
  const [choice, setChoice] = useState<MorningChoice | null>(null);
  const [permission, setPermission] = useState<Permission | null>(null);

  useEffect(() => {
    showWhileOpen();
    let live = true;
    const start = async () => {
      // A file that cannot be read shows the default, without planning it (`replanMornings`).
      const kept = (await readChoice(morningStore())) ?? DEFAULT_CHOICE;
      if (live) {
        setChoice(kept);
      }
      const given = await permissionNow();
      if (live) {
        setPermission(given);
      }
      await replanMornings();
    };
    void start();
    // The engine of the context is the app's (`appEngine`), the one the planning reads: SyncProvider
    // is given another only by tests, which make it the app's too.
    const offApplied = engine?.onApplied(() => void replanMornings());
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        return;
      }
      const again = async () => {
        const read = await permissionNow();
        if (live) {
          setPermission(read);
        }
        await replanMornings();
      };
      void again();
    });
    return () => {
      live = false;
      offApplied?.();
      subscription.remove();
    };
  }, [engine]);

  useEffect(() => onTouch(() => router.dismissTo('/')), [router]);

  const keep = useCallback(async (previous: MorningChoice, next: MorningChoice) => {
    setChoice(next);
    try {
      await morningStore().write(rawOf(next));
    } catch {
      // Not kept: the switch and the hour go back to what is kept and planned.
      setChoice(previous);
      return;
    }
    await replanMornings();
  }, []);

  const turn = useCallback(
    async (on: boolean) => {
      if (choice === null) {
        return;
      }
      if (on && permission === 'undetermined') {
        setPermission(await askOnce().catch((): Permission => 'undetermined'));
      }
      await keep(choice, { ...choice, on });
    },
    [choice, permission, keep],
  );

  const setHour = useCallback(
    async (minutes: number) => {
      if (choice !== null) {
        await keep(choice, { ...choice, minutes });
      }
    },
    [choice, keep],
  );

  const value = useMemo(
    () => ({ choice, permission, turn, setHour }),
    [choice, permission, turn, setHour],
  );
  return <MorningContext.Provider value={value}>{children}</MorningContext.Provider>;
}
