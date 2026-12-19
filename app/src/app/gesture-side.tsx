import { Redirect, useLocalSearchParams } from 'expo-router';

import { GestureSideSheet } from '@/features/settings/GestureSideSheet';

export default function GestureSide() {
  const { side } = useLocalSearchParams<{ side?: string }>();
  return side === 'right' || side === 'left' ? (
    <GestureSideSheet side={side} />
  ) : (
    <Redirect href="/settings" />
  );
}
