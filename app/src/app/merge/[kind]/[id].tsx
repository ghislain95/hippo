import { Redirect, useLocalSearchParams } from 'expo-router';

import { MergeTargetSheet } from '@/features/classification/MergeTargetSheet';
import { mergeRouteOf } from '@/features/classification/routeParams';

export default function Merge() {
  const params = useLocalSearchParams<{ kind: string; id: string }>();
  const route = mergeRouteOf(params.kind, params.id);
  return route === null ? (
    <Redirect href="/explore" />
  ) : (
    <MergeTargetSheet kind={route.kind} id={route.id} />
  );
}
