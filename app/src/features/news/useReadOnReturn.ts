import { useQueryClient } from '@tanstack/react-query';
import { useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { NEWS_QUERY_KEY } from './useNewsChoices';
import { NEWS_MUTATION_KEY } from './useNewsWrites';

/** Back from the background sooner, the choices shown are still good enough to be changed. */
const FRESH_MS = 60 * 60 * 1000;

/**
 * Reads the choices again when the app comes back with old ones on the screen: they can be changed,
 * and nothing tells their age. Not while a change waits, which has them read again itself, nor under
 * a sheet, which holds what is being written.
 */
export function useReadOnReturn(): void {
  const queryClient = useQueryClient();
  const navigation = useNavigation();
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const readAt = queryClient.getQueryState(NEWS_QUERY_KEY)?.dataUpdatedAt ?? 0;
      if (
        state === 'active' &&
        navigation.isFocused() &&
        readAt > 0 &&
        Date.now() - readAt > FRESH_MS &&
        queryClient.isMutating({ mutationKey: NEWS_MUTATION_KEY }) === 0
      ) {
        void queryClient.refetchQueries({ queryKey: NEWS_QUERY_KEY });
      }
    });
    return () => subscription.remove();
  }, [navigation, queryClient]);
}
