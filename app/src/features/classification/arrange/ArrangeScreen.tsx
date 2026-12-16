import { Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { findInTree, placeChoices } from '@/features/classification/categoryChanges';
import { tell } from '@/features/classification/dialogs';
import { oneLine, placeLabel } from '@/features/classification/names';
import { PlaceList } from '@/features/classification/PlaceList';
import { useClassificationWrites } from '@/features/classification/useClassificationWrites';
import { WritePending } from '@/features/classification/WritePending';
import { CopyGate } from '@/features/offline/CopyGate';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { ArrangeRow, type RowGesture } from './ArrangeRow';
import { siblingsIn } from './draft';
import { DragCopy } from './DragCopy';
import { DropMark } from './DropMark';
import { arrangeAlertOf, saysChanged } from './outcomes';
import { arrangedRows, branchOf } from './rows';
import { useArrangement } from './useArrangement';
import { useDrag } from './useDrag';
import { useLeaveArrangement } from './useLeaveArrangement';

type Props = {
  /** The categories unfolded on the shelves. */
  unfolded: readonly number[];
};

const HINT = 'Glisse une catégorie entre deux autres, ou sur une autre pour la mettre dedans.';

/**
 * « Organiser » (category-order design D7): the whole tree, rearranged by dragging, or by the
 * gestures of VoiceOver. Nothing is written before « Terminé », which sends everything once.
 */
export function ArrangeScreen({ unfolded: opened }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const headerHeight = useHeaderHeight();
  const safeArea = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const writes = useClassificationWrites();
  const { pending } = writes;
  const arranged = useArrangement(opened, pending);
  const { tree, unfolded, arrangement, change, toggle } = arranged;
  const leave = useLeaveArrangement(arranged.draft, arrangement !== null, pending);
  /** The category « Déplacer vers… » was chosen on: its places are shown. */
  const [moving, setMoving] = useState<number | null>(null);
  const moved = moving === null ? null : (findInTree(tree, moving)?.category ?? null);

  const rows = useMemo(() => arrangedRows(tree, unfolded), [tree, unfolded]);
  const dragRows = useMemo(
    () =>
      rows.map(({ category, parentId, depth, unfolded: open }) => ({
        id: category.id,
        parentId,
        depth,
        unfolded: open,
      })),
    [rows],
  );

  const { dragged, aim, copyBottom, scrolled, areaProps, listProps, onRowLayout, onRowsLayout } =
    useDrag({
      rows: dragRows,
      handles: { right: theme.spacing.lg, width: theme.sizes.target },
      visible: { top: headerHeight, bottom: windowHeight - safeArea.bottom },
      enabled: !pending && moved === null,
      branchOf: (id) => branchOf(tree, id),
      onGrab: arranged.hold,
      onRest: (id) => {
        if (rows.some((row) => row.category.id === id && row.category.subcategories.length > 0)) {
          arranged.unfold([id]);
        }
      },
      onRelease: (id, place) => {
        arranged.letGo();
        if (place !== null) {
          change(id, place);
        }
      },
    });
  const copied = dragged === null ? null : (findInTree(tree, dragged.id)?.category ?? null);

  const onToggle = useCallback(
    (id: number) => {
      if (!pending) {
        toggle(id);
      }
    },
    [pending, toggle],
  );

  const onGesture = useCallback(
    (id: number, gesture: RowGesture) => {
      if (pending) {
        return;
      }
      if (gesture === 'move') {
        setMoving(id);
        return;
      }
      const parentId = findInTree(tree, id)?.parents.at(-1)?.id ?? null;
      const siblings = siblingsIn(tree, parentId);
      const at = siblings.indexOf(id);
      const before = siblings[gesture === 'raise' ? at - 1 : at + 2] ?? null;
      change(id, { kind: 'between', parentId, before });
    },
    [change, pending, tree],
  );

  // A second finger on the bar must not send, or drop, what the first one still drags.
  const held = pending || dragged !== null;

  const cancel = () => {
    leave();
    AccessibilityInfo.announceForAccessibility("Rien n'a changé");
  };

  const finish = async () => {
    if (arrangement === null) {
      leave();
      return;
    }
    const outcome = await writes.arrangeCategories(arrangement);
    if (outcome.kind === 'done') {
      leave();
      AccessibilityInfo.announceForAccessibility('Catégories réorganisées');
      return;
    }
    if (saysChanged(outcome)) {
      arranged.refused();
    }
    const text = arrangeAlertOf(outcome);
    if (text !== null) {
      tell(text);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      {moved === null ? (
        <Stack.Screen
          options={{
            title: 'Organiser',
            headerLeft: () => <HeaderButton label="Annuler" disabled={held} onPress={cancel} />,
            headerRight: () => (
              <HeaderButton label="Terminé" bold disabled={held} onPress={() => void finish()} />
            ),
          }}
        />
      ) : (
        <Stack.Screen
          options={{
            title: `Déplacer « ${oneLine(moved.name)} »`,
            headerLeft: () => (
              <HeaderButton label="Organiser" back onPress={() => setMoving(null)} />
            ),
            headerRight: () => null,
          }}
        />
      )}
      {/* It stays below the places: taken down, the list would lose where it was. */}
      <View
        {...areaProps}
        testID="arrange-area"
        pointerEvents={pending ? 'none' : 'auto'}
        accessibilityElementsHidden={moved !== null}
        style={styles.screen}
      >
        <Animated.ScrollView
          {...listProps}
          testID="arrange-list"
          contentContainerStyle={{ padding: theme.spacing.lg }}
        >
          {arranged.unavailable ? <CopyGate gate="unavailable" /> : null}
          <ThemedText size="callout" color="textMuted" style={{ paddingBottom: theme.spacing.md }}>
            {HINT}
          </ThemedText>
          <View
            testID="arrange-rows"
            onLayout={onRowsLayout}
            style={[
              styles.surface,
              { borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
            ]}
          >
            {rows.map(
              ({ category, parents, depth, unfolded: open, rank, siblings, movable }, index) => (
                <ArrangeRow
                  key={category.id}
                  id={category.id}
                  name={oneLine(category.name)}
                  place={placeLabel(parents)}
                  proposed={category.status === 'proposed'}
                  icon={category.display_icon}
                  colour={category.display_color}
                  count={category.item_count}
                  depth={depth}
                  rank={rank}
                  siblings={siblings}
                  movable={movable}
                  expanded={category.subcategories.length > 0 ? open : undefined}
                  first={index === 0}
                  dimmed={dragged?.branch.has(category.id) ?? false}
                  reducedMotion={reducedMotion}
                  onToggle={onToggle}
                  onGesture={onGesture}
                  onLayout={onRowLayout}
                />
              ),
            )}
          </View>
        </Animated.ScrollView>
        <DragCopy
          bottom={copyBottom}
          name={copied === null ? null : oneLine(copied.name)}
          icon={copied?.display_icon ?? ''}
          colour={copied?.display_color ?? ''}
        />
        <DropMark scrolled={scrolled} mark={aim?.mark ?? null} />
      </View>
      {moved === null ? null : (
        <ScrollView
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }]}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ padding: theme.spacing.lg }}
        >
          <PlaceList
            places={placeChoices(moved.id, tree)}
            parentId={moved.parent_id}
            onChoose={(parentId) => {
              if (change(moved.id, { kind: 'onto', parentId })) {
                setMoving(null);
              }
            }}
          />
        </ScrollView>
      )}
      {pending ? (
        <View
          pointerEvents="none"
          style={[styles.pending, { bottom: safeArea.bottom + theme.spacing.lg }]}
        >
          <View
            style={{
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radius.pill,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface,
            }}
          >
            <WritePending pending />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  surface: {
    overflow: 'hidden',
  },
  // Over the list, wherever it is scrolled.
  pending: {
    alignItems: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
