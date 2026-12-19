// The only importer of expo-notifications (morning-notification design D4): the permission, the
// notifications handed to iOS, and the touches. Local notifications only: the plugin adds no APNs
// entitlement (app.config.ts, design D11). No log in this module.
import * as Notifications from 'expo-notifications';
import { IosAuthorizationStatus as Status } from 'expo-notifications';
import { Linking } from 'react-native';

import type { PlannedNotification } from './plan';

/** What iOS allows Hippo: granted, refused, or never asked. */
export type Permission = 'granted' | 'denied' | 'undetermined';

export async function readPermission(): Promise<Permission> {
  return permissionOf(await Notifications.getPermissionsAsync());
}

/** Asks iOS, which shows its question only the first time: alerts and sounds, no badge (D7). */
export async function askPermission(): Promise<Permission> {
  return permissionOf(
    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    }),
  );
}

function permissionOf({ ios, granted }: Notifications.NotificationPermissionsStatus): Permission {
  switch (ios?.status) {
    case Status.NOT_DETERMINED:
      return 'undetermined';
    case Status.AUTHORIZED:
    case Status.PROVISIONAL:
    case Status.EPHEMERAL:
      return 'granted';
    case Status.DENIED:
      return 'denied';
    default:
      return granted ? 'granted' : 'denied';
  }
}

/** A notification closer than this is not planned: iOS refuses a date already passed. */
const MIN_AHEAD_MS = 60_000;

/**
 * Hands iOS these notifications, each under its identifier, which replaces the one planned before
 * it, then removes the others the app planned (design D2): a planning cut in its middle leaves the
 * notifications of the previous one. One that iOS refuses does not stop the others.
 */
export async function replaceAll(planned: readonly PlannedNotification[]): Promise<void> {
  const kept = new Set<string>();
  for (const { id, at, title, body } of planned) {
    if (at - Date.now() < MIN_AHEAD_MS) {
      continue;
    }
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title, body, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
      kept.add(id);
    } catch {
      // Refused by iOS: the next planning tries again.
    }
  }
  // Every other is cancelled even when one fails; the first failure is then thrown, so that the
  // planning is not taken as done (`replanMornings` ends on it, the next planning tries again).
  let failure: unknown = null;
  for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!kept.has(identifier)) {
      try {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      } catch (error) {
        failure ??= error;
      }
    }
  }
  if (failure !== null) {
    throw failure;
  }
}

/** A notification arriving while the app is open is shown as a banner, without sound nor badge. */
export function showWhileOpen(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Calls `listener` at each touch on a notification of the app; answers how to stop. */
export function onTouch(listener: () => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      listener();
    }
  });
  return () => subscription.remove();
}

/** Opens the page of Hippo in the iOS Settings. */
export function openIosSettings(): void {
  void Linking.openSettings();
}
