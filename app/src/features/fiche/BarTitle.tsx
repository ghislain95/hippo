import { Stack } from 'expo-router';

import { useLive, type Live } from './live';

/** The title of the item in the native bar, once its header is scrolled past. */
export function BarTitle({ title, passed }: { title: string; passed: Live<boolean> }) {
  const shown = useLive(passed);
  return <Stack.Screen options={{ title: shown ? title : '' }} />;
}
