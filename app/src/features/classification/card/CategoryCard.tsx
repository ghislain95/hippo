import { Stack, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type FlatList,
  type ViewInstance,
} from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { listCategories } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { WaitWave } from '@/ui/art/WaitWave';
import { categoryFill, groundOf } from '@/ui/colour';
import { BarButton } from '@/ui/glass/BarButton';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import { HeaderButton } from '@/ui/HeaderButton';
import { useBarTitles } from '@/ui/largeTitle';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useKeyboardHeight } from '@/ui/useKeyboardHeight';
import { TurnedGround } from '@/ui/motion/Turned';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { useAwaitedCategories } from '../awaitedCategories';
import { findInTree } from '../categoryChanges';
import { ColourSwatches } from '../ColourSwatches';
import { IconPicker } from '../IconPicker';
import { hasSubcategories } from '../mergeTargets';
import { alertOf } from '../problems';
import { SENDING } from '../WritePending';
import { CardPanel, CardTabs, StillHeader, useCardHeaderHeight } from './CardHead';
import { CardHeader } from './CardHeader';
import { CardList } from './CardList';
import type { CardRow } from './cardRows';
import { openCard, type CardOpened, type CardTab } from './cardState';
import { cardTexts } from './cardTexts';
import { SelfScope } from './SelfRow';
import { useCategoryCard } from './useCategoryCard';

type Props = {
  /** The category edited; null creates one. */
  categoryId: number | null;
  /** Where a new category goes first: the first level (null) or under this category. */
  parentId?: number | null;
  /** What its name is first: typed in « Ranger ». */
  name?: string;
  /** The item whose « Ranger » opened it: that sheet is told of the category. Never sent. */
  itemId?: string | null;
  tab: CardTab;
};

const NO_TREE: CategoryNode[] = [];

const titleOf = (creating: boolean) => (creating ? cardTexts.newTitle : cardTexts.editTitle);

/**
 * The one card that creates, edits and moves a category (category-card design D1). It starts from the copy
 * as it was when it opened: a sync meanwhile does not reset what is typed, and brings its tree up to date.
 */
export function CategoryCard({ categoryId, parentId = null, name, itemId = null, tab }: Props) {
  const router = useRouter();
  const theme = useTheme();
  const copy = useCopyQuery(['categoryCard'], listCategories);
  const [opened, setOpened] = useState<CardOpened | 'gone' | null>(null);

  // Once open, a copy that cannot be read any more takes nothing typed away: the tree stays as it was.
  const [held, setHeld] = useState(copy.value);
  if (copy.value !== undefined && copy.value !== held) {
    setHeld(copy.value);
  }
  // One may go under a category created a moment before, that no sync has brought.
  const { tree } = useAwaitedCategories(copy.value ?? held ?? NO_TREE);

  // The snapshot is taken once, at the first fresh read of the copy (a cached answer may predate
  // the last sync): React's state adjusted while rendering, not an effect, so that the card never
  // draws the fields twice.
  if (opened === null && copy.settled && copy.value !== undefined) {
    const category = categoryId === null ? null : findInTree(tree, categoryId)?.category;
    setOpened(category === undefined ? 'gone' : openCard(category, parentId, tree, name));
  }

  if (opened === 'gone' || opened === null || held === undefined) {
    return (
      <>
        <Stack.Screen
          options={{
            title: titleOf(categoryId === null),
            headerLeft: () => (
              <HeaderButton label={cardTexts.cancel} onPress={() => router.back()} />
            ),
            headerRight: () => null,
          }}
        />
        <View style={{ padding: theme.spacing.xl }}>
          {copy.unavailable ? (
            <CopyGate gate="unavailable" />
          ) : opened === 'gone' ? (
            <ThemedText color="textMuted">
              {alertOf({ kind: 'gone' }, 'category')?.title}
            </ThemedText>
          ) : null}
        </View>
      </>
    );
  }
  return <CardBody opened={opened} tree={tree} tab={tab} itemId={itemId} />;
}

/** Under this height, the header, the tabs and a keyboard leave nothing of the list: all scrolls. */
const LOW_WINDOW = 700;

type BodyProps = {
  opened: CardOpened;
  tree: CategoryNode[];
  tab: CardTab;
  itemId: string | null;
};

function CardBody({ opened, tree, tab, itemId }: BodyProps) {
  const router = useRouter();
  const theme = useTheme();
  const barTitles = useBarTitles();
  const large = useAccessibilityTextSize();
  // Never from the keyboard: the field typed in would be mounted again, and the keyboard closed.
  const scrolls = useWindowDimensions().height < LOW_WINDOW || large;
  const headerRef = useRef<ViewInstance>(null);
  const card = useCategoryCard(opened, tree, { tab, itemId, header: headerRef });
  const { state, view, write, path, headerLeft } = card;
  const { button } = view;
  const { category } = opened;
  const creating = category === null;
  const waits = button.label === SENDING;

  // At these sizes the button is in the bar, too narrow for what is missing.
  const missing =
    large && (button.does === 'askName' || button.does === 'showPlaces') ? button.label : null;
  const nameSaid = view.nameProblem ?? (view.isRefused ? write.taken : null) ?? missing;
  // Not that a name is missing, when nothing was typed yet.
  useAnnounced(nameSaid === cardTexts.askName ? null : nameSaid);
  useAnnounced(view.descriptionProblem);
  useAnnounced(waits ? SENDING : null);

  const list = useRef<FlatList<CardRow>>(null);
  const reducedMotion = useReducedMotion();
  const refusals = useRef(write.refusals);
  useEffect(() => {
    if (refusals.current !== write.refusals) {
      refusals.current = write.refusals;
      if (scrolls) {
        list.current?.scrollToOffset({ offset: 0, animated: !reducedMotion });
      }
    }
  }, [reducedMotion, scrolls, write.refusals]);

  const keyboardHeight = useKeyboardHeight();
  const homeIndicator = useBottomInset();
  const headerHeight = useHeaderHeight();
  /** The field of the places is typed in: the header leaves its room to what is found. */
  const [searches, setSearches] = useState(false);
  const covers = searches && !scrolls;
  const [cardHeaderHeight, setCardHeaderHeight] = useCardHeaderHeight();
  const [noticeHeight, setNoticeHeight] = useState(0);
  const [barHeight, setBarHeight] = useBarHeight();
  // The button is under the keyboard while it is up.
  const bottom = Math.max(homeIndicator + (large ? 0 : barHeight), keyboardHeight);

  const colours = categoryFill(view.colour);
  const offline = useSyncSelector((sync) => sync.kind === 'offline');
  const proposed = category?.status === 'proposed';
  const header = (
    <CardHeader
      ref={headerRef}
      hasLeft={headerLeft}
      id={category?.id ?? null}
      path={view.path}
      colour={view.colour}
      icon={view.icon}
      name={state.fields.name}
      description={state.fields.description}
      onName={card.setName}
      onDescription={card.setDescription}
      onIcon={() => card.setTab('look')}
      nameSaid={nameSaid}
      descriptionSaid={view.descriptionProblem}
      editable={!write.sending}
      nameField={card.nameField}
    />
  );
  const tabs = (
    <CardTabs
      tab={state.tab}
      onTab={card.setTab}
      offline={offline}
      proposed={proposed}
      searches={covers}
      onNoticeHeight={setNoticeHeight}
    />
  );
  const cardList = (
    <CardList
      ref={list}
      tree={tree}
      selfId={category?.id ?? null}
      parentId={view.place === undefined ? undefined : (view.place?.category.id ?? null)}
      tab={state.tab}
      search={state.search}
      onSearch={card.setSearch}
      onPlace={card.setPlace}
      disabled={write.sending}
      head={
        scrolls ? (
          <View testID="card-head" style={{ backgroundColor: theme.colors.background }}>
            {header}
            {tabs}
          </View>
        ) : null
      }
      onSearches={setSearches}
      noticeHeight={offline || proposed ? noticeHeight : 0}
      look={
        <View style={{ gap: theme.spacing.lg }}>
          <ColourSwatches
            value={view.swatch}
            parentName={view.parentName}
            disabled={write.sending}
            onChange={card.setColour}
          />
          <IconPicker
            value={state.fields.icon}
            parentName={view.parentName}
            disabled={write.sending}
            onChange={card.setIcon}
          />
        </View>
      }
      // Where all scrolls, the name of a new category would leave the window.
      opensOnSelf={!scrolls || !creating}
      coveredBottom={bottom}
    />
  );

  return (
    <SelfScope
      value={{
        name: state.fields.name,
        colour: view.colour,
        icon: view.icon,
        isNew: creating,
        path,
        follows: category !== null && hasSubcategories(category, tree),
      }}
    >
      <Stack.Screen
        options={{
          title: titleOf(creating),
          headerTransparent: true,
          scrollEdgeEffects: { top: 'hidden' },
          headerTitleStyle: { ...barTitles.headerTitleStyle, color: colours.on },
          headerTintColor: colours.on,
          headerUserInterfaceStyle: groundOf(colours),
          headerLeft: () => (
            <HeaderButton
              label={cardTexts.cancel}
              colour={colours.on}
              onPress={() => router.back()}
            />
          ),
          headerRight: () =>
            !large ? null : waits ? (
              <WaitWave label={SENDING} colour={colours.on} />
            ) : (
              <HeaderButton
                label={creating ? cardTexts.create : cardTexts.save}
                bold
                colour={colours.on}
                disabled={button.does !== 'write'}
                onPress={card.press}
              />
            ),
        }}
      />
      {scrolls ? (
        <>
          {cardList}
          {/* Under the native bar, over what goes under it. */}
          <View
            testID="card-strip"
            pointerEvents="none"
            style={[
              styles.strip,
              {
                height: headerHeight,
                opacity: headerLeft ? 0 : 1,
              },
            ]}
          >
            <TurnedGround face={colours.fill} colour={colours.fill} radius={0} />
          </View>
        </>
      ) : (
        <>
          <StillHeader covered={covers} onHeight={setCardHeaderHeight}>
            {header}
          </StillHeader>
          <CardPanel headerHeight={cardHeaderHeight} searches={covers}>
            {tabs}
            {cardList}
          </CardPanel>
        </>
      )}
      {large ? null : <PageFade height={barHeight} />}
      {large ? null : (
        <FloatingBar testID="card-bar" onHeight={setBarHeight}>
          <BarButton
            kind={button.does === 'write' ? 'ink' : 'glass'}
            icon={
              button.does === 'askName' || button.does === 'showPlaces' ? 'pencil' : 'checkmark'
            }
            label={button.label}
            alone
            disabled={button.does === 'nothing'}
            onPress={card.press}
          />
        </FloatingBar>
      )}
    </SelfScope>
  );
}

const styles = StyleSheet.create({
  strip: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
});
