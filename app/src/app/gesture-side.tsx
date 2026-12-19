import { Redirect, useLocalSearchParams } from 'expo-router';

import { GestureSideSheet } from '@/features/settings/GestureSideSheet';

/** `gesture-side?kind=edition|item&side=right|left`; any other value goes back to Réglages. */
export default function GestureSide() {
  const { kind, side } = useLocalSearchParams<{ kind?: string; side?: string }>();
  return (kind === 'edition' || kind === 'item') && (side === 'right' || side === 'left') ? (
    <GestureSideSheet kind={kind} side={side} />
  ) : (
    <Redirect href="/settings" />
  );
}
