import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useContext, useEffect } from 'react';
import { Alert } from 'react-native';

import type { CaptureNotice } from '@/features/offline/captures';
import { getItem } from '@/features/offline/queries';
import type { SyncEngine } from '@/features/offline/sync';
import { SyncContext } from '@/features/offline/useSyncState';

import { duplicateMessage, noticeTexts } from './texts';

/**
 * A duplicate waits for the end of the sheet's closing: on a fast network, its answer comes while the
 * sheet that captured it is still leaving the screen.
 */
const SHEET_CLOSING_MS = 400;

type NavigationTree = { index?: number; routes: { name: string; state?: NavigationTree }[] };

/** Whether the tabs are what is shown, without any sheet above them. */
function tabsAreShown(state: NavigationTree | undefined): boolean {
  const shown = state?.routes[state.index ?? state.routes.length - 1];
  return shown !== undefined && (shown.name === '(tabs)' || tabsAreShown(shown.state));
}

/**
 * Says once what becomes of a capture outside its line (C8, C9, app-capture design D5): a link
 * that was already in Hippo (RG-04), an image iOS deleted before its sending (RG-06). « Ouvrir » is
 * offered when the copy holds the item, and never over a sheet: leaving it could lose what is being
 * typed there. Mounted once under `SyncProvider`; draws nothing, logs nothing.
 */
export function CaptureNotices() {
  const engine = useContext(SyncContext);
  const router = useRouter();
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    if (engine === null) {
      return undefined;
    }
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const sayDuplicate = async (notice: Extract<CaptureNotice, { kind: 'duplicate' }>) => {
      const { itemId } = notice;
      const openable =
        itemId !== null &&
        (await isInCopy(engine, itemId)) &&
        tabsAreShown(navigation.getRootState());
      Alert.alert(noticeTexts.duplicate, duplicateMessage(notice), [
        { text: noticeTexts.ok, style: 'cancel' },
        ...(openable
          ? [
              {
                text: noticeTexts.open,
                onPress: () =>
                  router.navigate({
                    pathname: '/(tabs)/(today)/item/[id]',
                    params: { id: itemId },
                  }),
              },
            ]
          : []),
      ]);
    };
    const unsubscribe = engine.onCaptureNotice((notice) => {
      if (notice.kind === 'imageLost') {
        Alert.alert(noticeTexts.imageLost, noticeTexts.imageLostMessage, [
          { text: noticeTexts.ok },
        ]);
        return;
      }
      const timer = setTimeout(() => {
        timers.delete(timer);
        void sayDuplicate(notice);
      }, SHEET_CLOSING_MS);
      timers.add(timer);
    });
    return () => {
      unsubscribe();
      timers.forEach(clearTimeout);
    };
  }, [engine, navigation, router]);

  return null;
}

/** Whether the copy holds the item at this moment; a copy that cannot be read holds nothing. */
async function isInCopy(engine: SyncEngine, itemId: string): Promise<boolean> {
  try {
    const db = await engine.database();
    return db !== null && (await getItem(db, itemId)) !== null;
  } catch {
    return false;
  }
}
