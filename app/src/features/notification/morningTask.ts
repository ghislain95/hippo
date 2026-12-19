import { appEngine } from '@/features/offline/appEngine';

import { defineMorningTask, onMorningTaskExpired } from './backgroundTask';
import { replanMornings } from './replan';

// The background task of the morning notification (morning-notification design D5), defined when
// this module loads: the entry of the app (index.ts) imports it before expo-router. The app's own engine,
// the copy's one writer, syncs (the editions with the rest), then the notifications are planned
// again. A server out of reach leaves the copy and the planned notifications as they were.
defineMorningTask(async () => {
  const engine = appEngine();
  await engine.sync();
  await engine.idle();
  await replanMornings();
});

// iOS ends the task when it decides: its sync stops there, what it applied stays.
onMorningTaskExpired(() => appEngine().cancel());
