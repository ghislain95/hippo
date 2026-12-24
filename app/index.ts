// The entry of the app: the launch screen is held before anything else is loaded (capture-and-states
// design D1), then the background task of the morning notification is defined before
// expo-router loads the routes, so that a task iOS starts in the background finds it defined
// (morning-notification design D4; expo-task-manager: « defined after the JavaScript bundle
// finished loading » otherwise).
import '@/features/launch/holdAtStart';
import '@/features/notification/morningTask';
import 'expo-router/entry';
