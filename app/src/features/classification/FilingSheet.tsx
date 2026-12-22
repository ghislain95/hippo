import { Stack, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { HeaderButton } from '@/ui/HeaderButton';
import { ITEM_GONE } from '@/ui/itemGone';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ContentTypeList } from './ContentTypeList';
import { FilingTree } from './FilingTree';
import { filingTexts } from './filingTexts';
import { useCloseSheet } from './useCloseSheet';
import { useItemFiling } from './useItemFiling';

type Props = { itemId: string };

/**
 * « Ranger » (secondary-categories design D8): the categories of an item in the tree of the library,
 * then its type. Each change is written at once, and the sheet stays open until it is closed.
 */
export function FilingSheet({ itemId }: Props) {
  const router = useRouter();
  const item = useItemFiling(itemId);
  const { now } = item;
  return (
    <>
      <Stack.Screen
        options={{
          title: filingTexts.title,
          headerRight: () => (
            <HeaderButton label={filingTexts.close} bold onPress={() => router.back()} />
          ),
        }}
      />
      <SheetBody testID="filing-sheet" gone={item.gone} unavailable={item.unavailable}>
        {now === null ? null : (
          <>
            <FilingTree
              tree={item.tree}
              filing={now.filing}
              onChange={(filing) => void item.file(filing)}
            />
            <ContentTypeList
              title={filingTexts.type}
              types={item.types}
              selected={now.contentType}
              onChoose={(key) => {
                if (key !== now.contentType) {
                  void item.giveType(key);
                }
              }}
              onNew={() => router.navigate('/type/new')}
              footnote={item.hasFiche ? filingTexts.keepsLayout : undefined}
            />
          </>
        )}
      </SheetBody>
    </>
  );
}

/** The type alone, opened by the one of the header: a touch gives it and closes the sheet. */
export function ItemTypeSheet({ itemId }: Props) {
  const router = useRouter();
  const close = useCloseSheet();
  const item = useItemFiling(itemId);
  const { now } = item;
  const choose = async (key: string) => {
    if (key === now?.contentType || (await item.giveType(key))) {
      close();
    }
  };
  return (
    <>
      <Stack.Screen
        options={{
          title: filingTexts.type,
          headerLeft: () => (
            <HeaderButton label={filingTexts.cancel} onPress={() => router.back()} />
          ),
        }}
      />
      <SheetBody testID="item-type-sheet" gone={item.gone} unavailable={item.unavailable}>
        {now === null ? null : (
          <ContentTypeList
            types={item.types}
            selected={now.contentType}
            onChoose={(key) => void choose(key)}
            onNew={() => router.navigate('/type/new')}
            footnote={item.hasFiche ? filingTexts.keepsLayout : undefined}
          />
        )}
      </SheetBody>
    </>
  );
}

type BodyProps = { testID: string; gone: boolean; unavailable: boolean; children: ReactNode };

/** What a sheet of an item scrolls, or why it shows nothing. */
function SheetBody({ testID, gone, unavailable, children }: BodyProps) {
  const theme = useTheme();
  return (
    <ScrollView
      testID={testID}
      style={{ backgroundColor: theme.colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
    >
      {unavailable ? <CopyGate gate="unavailable" /> : null}
      {gone ? <ThemedText color="textMuted">{ITEM_GONE}</ThemedText> : null}
      {children}
    </ScrollView>
  );
}
