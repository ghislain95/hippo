import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider, type NativeStackNavigationOptions } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { clearExports } from '@/api/download';
import { CaptureNotices } from '@/features/capture/CaptureNotices';
import { captureTexts } from '@/features/capture/texts';
import { CategoryFlightProvider } from '@/features/classification/flight/CategoryFlightProvider';
import { LaunchEnd } from '@/features/launch/LaunchEnd';
import { LibraryFilters } from '@/features/library/LibraryFilters';
import { NewsNotices } from '@/features/news/NewsNotices';
import { MorningNotifications } from '@/features/notification/MorningNotifications';
import { clearLeftoverPhotos } from '@/features/offline/queue/captureFiles';
import { ReplayRefusals } from '@/features/offline/ReplayRefusals';
import { SyncProvider } from '@/features/offline/SyncProvider';
import { RisingSeaProvider } from '@/features/review/opening/RisingSeaProvider';
import { createThemeChoiceStore } from '@/features/settings/deviceSettings';
import { sheetTexts } from '@/features/shopping/texts';
import { useBarTitles } from '@/ui/largeTitle';
import { GestureRoot } from '@/ui/motion/GestureRoot';
import { StatusBarProvider, statusBarOn } from '@/ui/statusBar';
import { TabBarProvider } from '@/ui/tabBar';
import { navigationThemeFor } from '@/ui/theme/theme';
import { ThemeChoiceProvider } from '@/ui/theme/themeChoice';
import { ToastProvider } from '@/ui/Toast';
import { useTheme } from '@/ui/theme/useTheme';

/** A sheet opened by a link has the tabs below it. */
export const unstable_settings = { anchor: '(tabs)' };

const sheet: NativeStackNavigationOptions = {
  presentation: 'formSheet',
  sheetAllowedDetents: [0.5, 1],
  sheetGrabberVisible: true,
};

/**
 * The theme chosen in Réglages, read before anything is drawn (settings design D1): the stack
 * below reads it. At launch, the export folder is emptied (settings design D6), and what a killed
 * app left of a photo being chosen or sent (app-capture design D7).
 */
export default function RootLayout() {
  const [store] = useState(createThemeChoiceStore);
  // Left by an app killed during an export, a choice or an upload: the app keeps none (RG-92).
  useEffect(() => {
    clearExports();
    clearLeftoverPhotos();
  }, []);
  return (
    <GestureRoot>
      <ThemeChoiceProvider store={store}>
        {/* Around the message of an action, which stands above the tabs or in their place. */}
        <TabBarProvider>
          <StatusBarProvider>
            <RootStack />
          </StatusBarProvider>
        </TabBarProvider>
      </ThemeChoiceProvider>
    </GestureRoot>
  );
}

function RootStack() {
  const [queryClient] = useState(() => new QueryClient());
  const theme = useTheme();
  const barTitles = useBarTitles();
  const navigationTheme = useMemo(() => navigationThemeFor(theme), [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <SyncProvider>
        <MorningNotifications>
          <ReplayRefusals />
          <CaptureNotices />
          <LibraryFilters>
            <NewsNotices>
              <ThemeProvider value={navigationTheme}>
                {/* Over all of it, a message included, while the sea opens the review. */}
                <RisingSeaProvider>
                  {/* Above the tabs; a sheet, drawn by iOS, covers it: the message of an action on an event. */}
                  <ToastProvider>
                    {/* Over the sheets too: a category just created goes from its card to its place. */}
                    <CategoryFlightProvider>
                      <Stack
                        screenOptions={{
                          ...barTitles,
                          // Over a page; the tabs have their own (`(tabs)/_layout`).
                          ...statusBarOn(theme.scheme),
                          contentStyle: { backgroundColor: theme.colors.background },
                        }}
                      >
                        <Stack.Screen
                          name="(tabs)"
                          options={{ title: 'Hippo', headerShown: false }}
                        />
                        <Stack.Screen name="settings" options={{ ...sheet, title: 'Réglages' }} />
                        <Stack.Screen name="gesture-side" options={sheet} />
                        <Stack.Screen name="notification-hour" options={sheet} />
                        <Stack.Screen
                          name="capture"
                          options={{
                            ...sheet,
                            sheetAllowedDetents: [1],
                            title: captureTexts.title,
                          }}
                        />
                        <Stack.Screen
                          name="filter"
                          options={{
                            ...sheet,
                            contentStyle: { backgroundColor: theme.colors.surface },
                          }}
                        />
                        <Stack.Screen
                          name="category/new"
                          options={{ ...sheet, sheetAllowedDetents: [1] }}
                        />
                        <Stack.Screen
                          name="category/[id]"
                          options={{ ...sheet, sheetAllowedDetents: [1] }}
                        />
                        <Stack.Screen name="type/new" options={sheet} />
                        <Stack.Screen name="type/edit/[key]" options={sheet} />
                        <Stack.Screen
                          name="merge/[kind]/[id]"
                          options={{
                            ...sheet,
                            contentStyle: { backgroundColor: theme.colors.surface },
                          }}
                        />
                        <Stack.Screen
                          name="arrange"
                          options={{ presentation: 'fullScreenModal', title: 'Organiser' }}
                        />
                        <Stack.Screen name="annotations/[id]" options={sheet} />
                        {/* Whole: its starters are under its field, above the keyboard. */}
                        <Stack.Screen
                          name="note/[id]"
                          options={{ ...sheet, sheetAllowedDetents: [1] }}
                        />
                        <Stack.Screen name="transcript/[id]" options={sheet} />
                        <Stack.Screen name="contents/[id]" options={sheet} />
                        <Stack.Screen
                          name="shopping/[id]"
                          options={{ ...sheet, sheetAllowedDetents: [1], title: sheetTexts.title }}
                        />
                        <Stack.Screen
                          name="filing/[id]"
                          options={{ ...sheet, sheetAllowedDetents: [1] }}
                        />
                        <Stack.Screen
                          name="news-topic"
                          options={{ ...sheet, sheetAllowedDetents: [1] }}
                        />
                        <Stack.Screen
                          name="news-feed"
                          options={{ ...sheet, sheetAllowedDetents: [1] }}
                        />
                        <Stack.Screen name="+not-found" options={{ title: '' }} />
                      </Stack>
                    </CategoryFlightProvider>
                  </ToastProvider>
                </RisingSeaProvider>
              </ThemeProvider>
            </NewsNotices>
          </LibraryFilters>
          {/* After the screens: what they read of the copy has started when it looks. */}
          <LaunchEnd />
        </MorningNotifications>
      </SyncProvider>
    </QueryClientProvider>
  );
}
