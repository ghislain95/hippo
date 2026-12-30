import { Stack } from 'expo-router';

import { listTexts as followTexts } from '@/features/follow/texts';
import { TabStack } from '@/features/navigation/TabStack';
import { listTexts } from '@/features/shopping/texts';

/** A screen opened by a link has the first one of its tab below it. */
export const unstable_settings = {
  today: { anchor: 'index' },
  library: { anchor: 'library' },
};

const named = { title: '', headerLargeTitleEnabled: false };

export default function TabLayout({ segment }: { segment: string }) {
  return (
    <TabStack>
      {segment === '(today)'
        ? // An array, not a fragment: the stack reads its screens from its direct children.
          [
            <Stack.Screen
              key="index"
              name="index"
              // Its scene goes under the bar, and gives it its colours (`SceneBar`).
              options={{
                title: "Aujourd'hui",
                headerLargeTitleEnabled: false,
                headerTransparent: true,
                scrollEdgeEffects: { top: 'hidden' },
              }}
            />,
            // One card fills the screen: a large title would take its height.
            <Stack.Screen
              key="review"
              name="review"
              options={{
                title: 'Revue de la nuit',
                headerLargeTitleEnabled: false,
                // Since iOS 26, a swipe to the right anywhere goes back: here it passes a card
                // (review-deck design D8). The one from the left edge stays.
                fullScreenGestureEnabled: false,
              }}
            />,
            <Stack.Screen
              key="editions"
              name="editions/index"
              options={{ title: 'Matins précédents' }}
            />,
            <Stack.Screen key="edition" name="editions/[date]/index" options={{ title: '' }} />,
            // Its title is in its card, whole, and its cards start under the bar (news-cards design D2).
            <Stack.Screen
              key="story"
              name="editions/[date]/[story]"
              // One screen for an edition: a link to another event turns its cards, without it the
              // router would push a second one over them (news-cards design D1).
              dangerouslySingular={(_name, { date }) => String(date)}
              options={{ ...named, headerTransparent: true, scrollEdgeEffects: { top: 'hidden' } }}
            />,
            <Stack.Screen
              key="news"
              name="news/index"
              // Its gauges are set sideways, as the cards of the review are taken.
              options={{ title: 'Ta veille', fullScreenGestureEnabled: false }}
            />,
            // Their name is in the page, whole: a large title would cut it.
            <Stack.Screen key="general" name="news/general" options={named} />,
            <Stack.Screen key="topic" name="news/topic/[id]" options={named} />,
            <Stack.Screen key="feed" name="news/feed/[id]" options={named} />,
            <Stack.Screen
              key="follows"
              name="follows/index"
              options={{ title: followTexts.title }}
            />,
            // Its title is in the page, whole, as those of « Ta veille ».
            <Stack.Screen key="thread" name="follows/[id]" options={named} />,
          ]
        : [
            <Stack.Screen key="library" name="library" options={{ title: 'Bibliothèque' }} />,
            <Stack.Screen key="list" name="list" options={{ title: '' }} />,
            <Stack.Screen
              key="dive"
              name="dive"
              // Its water goes under the bar, and gives it its colours (`DiveBar`). No « Capturer » nor
              // « Réglages »: the menu of its periods alone.
              options={{
                title: 'Plonger',
                headerLargeTitleEnabled: false,
                headerTransparent: true,
                scrollEdgeEffects: { top: 'hidden' },
                unstable_headerRightItems: undefined,
              }}
            />,
          ]}
      <Stack.Screen
        name="shopping"
        // Its sea goes under the bar, and gives it its colours; its menu takes the place of « Capturer »
        // and « Réglages » (`SeaBar`).
        options={{
          title: listTexts.title,
          headerLargeTitleEnabled: false,
          headerTransparent: true,
          scrollEdgeEffects: { top: 'hidden' },
          unstable_headerRightItems: undefined,
        }}
      />
      <Stack.Screen
        name="item/[id]"
        options={{
          title: '',
          headerLargeTitleEnabled: false,
          unstable_headerRightItems: undefined,
        }}
      />
    </TabStack>
  );
}
