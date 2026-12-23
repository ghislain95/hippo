import {
  impactAsync,
  ImpactFeedbackStyle,
  notificationAsync,
  NotificationFeedbackType,
} from 'expo-haptics';

/**
 * A light tap of the iPhone's haptic engine, as when a swipe of Mail crosses the point where a
 * release does the action (E5-10). iOS plays nothing when the system haptics are off; a failure is
 * lost: it only accompanies what the screen already shows.
 */
export function tick(): void {
  impactAsync(ImpactFeedbackStyle.Light).catch(() => undefined);
}

/** The vibration of something finished: once, for what the user has just brought to its end. */
export function success(): void {
  notificationAsync(NotificationFeedbackType.Success).catch(() => undefined);
}
