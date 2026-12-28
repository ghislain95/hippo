import { Stack, useRouter } from 'expo-router';
import { memo } from 'react';

import { ScreenStatusBar } from '@/features/navigation/ScreenStatusBar';
import { categoryFill, groundOf } from '@/ui/colour';
import { headerIcon, headerMenu } from '@/ui/headerIcon';
import { useBarTitles } from '@/ui/largeTitle';
import { useTheme } from '@/ui/theme/useTheme';

import { useLibraryFilters } from './LibraryFilters';
import type { PageMenu } from './page/usePageMenu';

export type ListBarProps = {
  title: string;
  /** The list can be filtered: the copy has been read. */
  filterable: boolean;
  /** The colour of the category whose header it is on; none on any other list. */
  header?: string;
  /** That header has gone under it. */
  past?: boolean;
  /** « Gérer la catégorie »; none on any other list, nor once the copy lost the category. */
  menu?: PageMenu | null;
};

/**
 * The native bar of a list: title, search, « Capturer », « Filtrer », and the menu of a category. Drawn again only when what it
 * says or its colour changes, not while its title folds.
 */
export const ListBar = memo(function ListBar({
  title,
  filterable,
  header,
  past = false,
  menu = null,
}: ListBarProps) {
  const theme = useTheme();
  const router = useRouter();
  const barTitles = useBarTitles();
  const { change, searchBar } = useLibraryFilters('page');
  const over = header === undefined ? null : categoryFill(header);
  /** Null on the page: the colours of the theme. */
  const onHeader = past ? null : over;
  const ground = onHeader === null ? undefined : groundOf(onHeader);
  const { text, accent } = theme.colors;

  return (
    <>
      <Stack.Screen
        options={{
          title,
          // Every colour each time: what is left out would stay as it was.
          headerTitleStyle: {
            ...barTitles.headerTitleStyle,
            ...(over && { color: onHeader?.on ?? text }),
          },
          // Unfolded, it is only ever on the header.
          headerLargeTitleStyle: {
            ...barTitles.headerLargeTitleStyle,
            ...(over && { color: over.on }),
          },
          headerTintColor: onHeader?.on,
          // The glass of the items follows it: white under white icons, it would hide them.
          headerUserInterfaceStyle: ground,
          // The strip is what is under it: iOS lays no blur of its own over the page.
          headerTransparent: over === null ? undefined : true,
          scrollEdgeEffects: over === null ? undefined : { top: 'hidden' },
          unstable_headerRightItems: () => [
            headerIcon(theme, {
              label: 'Capturer',
              icon: 'plus',
              colour: onHeader?.on,
              onPress: () => router.navigate('/capture'),
            }),
            ...(filterable
              ? [
                  headerIcon(theme, {
                    label: 'Filtrer',
                    icon: 'line.3.horizontal.decrease',
                    colour: onHeader?.on,
                    onPress: () => router.navigate({ pathname: '/filter', params: { of: 'page' } }),
                  }),
                ]
              : []),
            ...(menu === null
              ? []
              : [
                  headerMenu(theme, {
                    label: 'Gérer la catégorie',
                    colour: onHeader?.on,
                    ...menu,
                  }),
                ]),
          ],
        }}
      />
      <Stack.SearchBar
        ref={searchBar}
        placeholder="Rechercher"
        placement="stacked"
        autoCapitalize="none"
        hideWhenScrolling
        // What is typed and the caret. iOS draws the rest of the field, by the style of the bar.
        textColor={over ? (onHeader?.on ?? text) : undefined}
        tintColor={over ? (onHeader?.on ?? accent) : undefined}
        onChangeText={(event) => change({ q: event.nativeEvent.text })}
      />
      {ground === undefined ? null : <ScreenStatusBar ground={ground} />}
    </>
  );
});
