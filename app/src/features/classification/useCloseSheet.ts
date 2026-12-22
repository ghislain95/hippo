import { useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/** Whether the sheet is still the screen shown, asked once its write is answered. */
export function useIsShown(): () => boolean {
  const navigation = useNavigation();
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return useCallback(() => mounted.current && navigation.isFocused(), [navigation]);
}

/**
 * Closes the sheet after its write, only while it is still the screen shown: closed meanwhile
 * (« Annuler », or swiped down while the write waited), going back would leave the tab instead.
 */
export function useCloseSheet(): () => void {
  const router = useRouter();
  const isShown = useIsShown();

  return useCallback(() => {
    if (isShown()) {
      router.back();
    }
  }, [isShown, router]);
}
