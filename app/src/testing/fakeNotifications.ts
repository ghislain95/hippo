// iOS notifications and background tasks in memory (morning-notification design D12): native
// boundaries jest does not run. `renderApp` mocks `expo-notifications` with `fakeNotificationsModule`,
// `expo-background-task` with `fakeBackgroundTaskModule` and `expo-task-manager` with
// `fakeTaskManagerModule`. Imported by tests only.

/** What iOS allows: its authorization status, as `IosAuthorizationStatus` numbers it. */
export type FakePermission = 'undetermined' | 'denied' | 'granted' | 'provisional';

const IOS_STATUS = { undetermined: 0, denied: 1, granted: 2, provisional: 3 } as const;

/** A notification as iOS holds it until its date. */
export type HeldNotification = { id: string; at: number; title: string; body: string };

type Listener = (response: { actionIdentifier: string }) => void;

const DEFAULT_ACTION = 'expo.modules.notifications.actions.DEFAULT';

export class FakeNotifications {
  /** What iOS allows now; the Settings app changes it at any time. */
  permission: FakePermission = 'granted';
  /** What the user answers to the question of iOS, the first time only. */
  answer: 'granted' | 'denied' = 'granted';
  /** The options of each question asked, in order; iOS shows only the first. */
  readonly questions: unknown[] = [];
  /** The notifications planned, by identifier, as iOS keeps them. */
  readonly held = new Map<string, HeldNotification>();
  /** Whether a handler shows the notifications while the app is open. */
  handled = false;
  /** The identifiers iOS refuses to plan, as for a date already passed. */
  readonly refused = new Set<string>();
  private readonly listeners = new Set<Listener>();

  /** The notifications planned, the earliest first. */
  planned(): HeldNotification[] {
    return [...this.held.values()].sort((a, b) => a.at - b.at);
  }

  /** The user touches a notification of the app. */
  touch(): void {
    for (const listener of this.listeners) {
      listener({ actionIdentifier: DEFAULT_ACTION });
    }
  }

  status() {
    const ios = IOS_STATUS[this.permission];
    const granted = this.permission === 'granted' || this.permission === 'provisional';
    return { granted, canAskAgain: this.permission === 'undetermined', ios: { status: ios } };
  }

  ask(options: unknown) {
    this.questions.push(options);
    if (this.permission === 'undetermined') {
      this.permission = this.answer;
    }
    return this.status();
  }

  schedule(request: {
    identifier: string;
    content: { title: string; body: string };
    trigger: { type: string; date: number };
  }): string {
    if (request.trigger.type !== 'date') {
      throw new Error(`Unexpected trigger ${request.trigger.type}`);
    }
    const { identifier: id, content, trigger } = request;
    if (this.refused.has(id) || trigger.date <= Date.now()) {
      throw new Error('Trigger date must be in the future');
    }
    this.held.set(id, { id, at: trigger.date, title: content.title, body: content.body });
    return id;
  }

  listen(listener: Listener) {
    this.listeners.add(listener);
    return { remove: () => this.listeners.delete(listener) };
  }
}

/** The background tasks: what is defined lives as long as the modules, what is asked per test. */
export class FakeBackgroundTasks {
  /** The tasks asked of iOS, with their options. */
  readonly registered = new Map<string, unknown>();
  /** How many times a task was asked, withdrawals not counted. */
  registrations = 0;
  /** Background tasks unavailable: Background App Refresh off, Low Power Mode. */
  restricted = false;
  /** iOS refuses the task, as the native module does when it is not configured. */
  refusal: Error | null = null;
  /** iOS ends the running task. */
  expire(): void {
    for (const listener of expirationListeners) {
      listener();
    }
  }

  /** iOS runs every task asked; answers what each executor answered. */
  async runAll(): Promise<unknown[]> {
    const results: unknown[] = [];
    for (const name of this.registered.keys()) {
      const executor = defined.get(name);
      if (executor === undefined) {
        throw new Error(`The task ${name} is asked but not defined`);
      }
      results.push(await executor({ data: null, error: null, executionInfo: {} }));
    }
    return results;
  }
}

type Executor = (body: unknown) => Promise<unknown>;

/** Defined at module load, once per test file, as the app does. */
const defined = new Map<string, Executor>();
/** Added at module load too. */
const expirationListeners = new Set<() => void>();

const state = { notifications: new FakeNotifications(), tasks: new FakeBackgroundTasks() };

/** A new iOS for the notifications and the tasks, which the modules use from now on. */
export function resetNotifications(): {
  notifications: FakeNotifications;
  tasks: FakeBackgroundTasks;
} {
  state.notifications = new FakeNotifications();
  state.tasks = new FakeBackgroundTasks();
  return state;
}

export const fakeNotificationsModule = {
  IosAuthorizationStatus: {
    NOT_DETERMINED: 0,
    DENIED: 1,
    AUTHORIZED: 2,
    PROVISIONAL: 3,
    EPHEMERAL: 4,
  },
  SchedulableTriggerInputTypes: { DATE: 'date', CALENDAR: 'calendar' },
  DEFAULT_ACTION_IDENTIFIER: DEFAULT_ACTION,
  getPermissionsAsync: async () => state.notifications.status(),
  requestPermissionsAsync: async (options: unknown) => state.notifications.ask(options),
  getAllScheduledNotificationsAsync: async () =>
    [...state.notifications.held.keys()].map((identifier) => ({ identifier })),
  cancelScheduledNotificationAsync: async (identifier: string) => {
    state.notifications.held.delete(identifier);
  },
  scheduleNotificationAsync: async (request: Parameters<FakeNotifications['schedule']>[0]) =>
    state.notifications.schedule(request),
  setNotificationHandler: (handler: unknown) => {
    state.notifications.handled = handler !== null;
  },
  addNotificationResponseReceivedListener: (listener: Listener) =>
    state.notifications.listen(listener),
};

export const fakeBackgroundTaskModule = {
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  BackgroundTaskStatus: { Restricted: 1, Available: 2 },
  // As the real one (build/BackgroundTask.js): a task not defined is refused, a restricted one is
  // not asked, silently.
  registerTaskAsync: async (name: string, options: unknown) => {
    if (!defined.has(name)) {
      throw new Error(
        `Task '${name}' is not defined. You must define a task using TaskManager.defineTask before registering.`,
      );
    }
    if (state.tasks.restricted) {
      return;
    }
    if (state.tasks.refusal !== null) {
      throw state.tasks.refusal;
    }
    state.tasks.registered.set(name, options);
    state.tasks.registrations += 1;
  },
  unregisterTaskAsync: async (name: string) => {
    state.tasks.registered.delete(name);
  },
  addExpirationListener: (listener: () => void) => {
    expirationListeners.add(listener);
    return { remove: () => expirationListeners.delete(listener) };
  },
};

export const fakeTaskManagerModule = {
  defineTask: (name: string, executor: Executor) => {
    defined.set(name, executor);
  },
  isTaskDefined: (name: string) => defined.has(name),
  isTaskRegisteredAsync: async (name: string) => state.tasks.registered.has(name),
};
