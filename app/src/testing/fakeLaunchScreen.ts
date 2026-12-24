// The launch screen iOS keeps over the app, as `expo-splash-screen` drives it (SplashScreenManager.swift;
// capture-and-states design D1): it leaves by itself at the first drawing, unless it was held before.
// `deviceMocks` replaces the package by `fakeLaunchScreenModule`. Imported by tests only.

export type LaunchExit = { fade?: boolean; duration?: number };

export class FakeLaunchScreen {
  /** Whether it still covers the app. */
  shown = true;
  /** How it left, each time it did: once, or the app would be covered again. */
  readonly exits: LaunchExit[] = [];
  /** What the test reads of the screens at the very moment it leaves. */
  onExit: (() => void) | null = null;
  options: LaunchExit = {};
  private held = false;

  hold(): void {
    this.held = true;
  }

  /** The app has drawn for the first time. */
  drawn(): void {
    if (!this.held) {
      this.hide();
    }
  }

  hide(): void {
    if (this.shown) {
      this.shown = false;
      this.exits.push(this.options);
      this.onExit?.();
    }
  }
}

let current = new FakeLaunchScreen();

/** A cold launch: iOS shows it again. */
export function resetLaunchScreen(): FakeLaunchScreen {
  current = new FakeLaunchScreen();
  return current;
}

export const fakeLaunchScreenModule = {
  setOptions: (options: LaunchExit) => {
    current.options = options;
  },
  preventAutoHideAsync: async () => {
    current.hold();
    return true;
  },
  hide: () => current.hide(),
};
