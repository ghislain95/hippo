import { useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Closes the sheet after its write, only while it is still the screen shown: closed meanwhile
 * (« Annuler », or swiped down while the write waited), going back would leave the tab instead.
 */
export function useCloseSheet(): () => void {
  const router = useRouter();
  const navigation = useNavigation();
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return useCallback(() => {
    if (mounted.current && navigation.isFocused()) {
      router.back();
    }
  }, [navigation, router]);
}
