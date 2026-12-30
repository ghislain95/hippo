import { Fragment, useEffect, useMemo, useRef, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { CategoryTree } from '@/features/classification/tree/CategoryTree';
import type { ShownCategory } from '@/features/classification/tree/shownRows';
import { tileLines, type TilePanel } from '@/features/classification/tree/tileLines';
import { useListAround } from '@/features/library/followedList';
import { categoryColour } from '@/ui/colour';
import { Arrival } from '@/ui/motion/Arrival';
import { ElasticPart, useSlack } from '@/ui/motion/elastic';
import { Fold } from '@/ui/motion/Fold';
import { Parted } from '@/ui/motion/Parted';
import { useParting, type Parting } from '@/ui/motion/parting';
import { useGlide, useLaidOut, type Glide, type LaidOut } from '@/ui/motion/scroll';
import { useShadow } from '@/ui/relief';
import { useTheme } from '@/ui/theme/useTheme';

import { categoryControl, type CategoryGestures } from './categoryControl';
import { CategoryRows, WholeCategory } from './CategoryRows';
import { CategoryTile } from './CategoryTile';

/**
 * How the curves of a tile glide (living-library design D3): 52 points over a screen, which leaves ten of
 * the drawing above the highest tile.
 */
const GLIDE: Glide = { share: 0.06, most: 52 };

type Props = {
  /** The line above the tiles, « Catégories ». */
  heading: ReactElement;
  rows: ShownCategory[];
  /** How many tiles stand on a line (`columnsFor`). */
  columns: number;
  gestures: CategoryGestures;
  reducedMotion: boolean;
  /** What they unfold is there at once (`useUnfolded`). */
  still: boolean;
};

/** How long after the one before a tile starts to roll its number (ms), and how many wait at most. */
const ROLLS = { step: 70, most: 5 };

/**
 * The roots in lines of tiles, in the order of the user (RG-132), each line followed by what its tiles
 * unfold (library-tiles design D2): nothing above a tile just touched moves, nor does the tile. In the
 * header of an `ItemList`, whose scroll moves the curves (design D3). When a page grows from a tile, its
 * neighbours make room (cards-that-open design D6). A fast scroll stretches them with the rest of the
 * shelves (`ElasticScope`).
 */
export function CategoryTiles({ heading, rows, columns, gestures, reducedMotion, still }: Props) {
  const theme = useTheme();
  // Followed from the top of the list: a block that comes above the categories moves the lines too.
  const section = useLaidOut(useListAround().bar);
  const lines = useLaidOut(section.top);
  const tiled = useMemo(() => tileLines(rows, columns), [rows, columns]);
  const parting = useParting(
    useMemo(() => tiled.map(({ tiles }) => tiles.map(({ category }) => category.id)), [tiled]),
  );
  /** The categories last drawn: one that comes grows into its place, one that changes line does not. */
  const drawn = useRef<ReadonlySet<number> | null>(null);
  useEffect(() => {
    drawn.current = new Set(rows.map(({ category }) => category.id));
  }, [rows]);
  return (
    <View testID="tiles-section" onLayout={section.onLayout} style={{ gap: theme.spacing.xs }}>
      <ElasticPart testID="tiles-heading" above={section.top}>
        {heading}
      </ElasticPart>
      <View testID="tile-lines" onLayout={lines.onLayout} style={{ gap: theme.spacing.md }}>
        {tiled.map(({ tiles, panels }, index) => (
          // By its place: a line keeps its tiles, each by its category, when a number changes.
          <Fragment key={index}>
            <TileLine
              index={index}
              tiles={tiles}
              parting={parting}
              above={lines.top}
              gestures={gestures}
              reducedMotion={reducedMotion}
              before={index * columns}
              isNew={(id) => drawn.current?.has(id) === false}
            />
            {tiles
              .filter(({ category }) => category.subcategories.length > 0)
              .map((tile) => (
                <Panel
                  key={tile.category.id}
                  line={index}
                  panel={panels.find(({ root }) => root === tile)}
                  parting={parting}
                  above={lines.top}
                  gestures={gestures}
                  reducedMotion={reducedMotion}
                  still={still}
                />
              ))}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

type LineProps = {
  /** Its place among the lines, from the top. */
  index: number;
  tiles: ShownCategory[];
  parting: Parting;
  /** Where the lines are. */
  above: LaidOut['top'];
  gestures: CategoryGestures;
  reducedMotion: boolean;
  /** How many tiles are above. */
  before: number;
  /** Whether a category was not among the tiles until now. */
  isNew: (id: number) => boolean;
};

const never = () => false;

/** One or two tiles beside each other, whose curves glide by one style. */
function TileLine({
  index,
  tiles,
  parting,
  above,
  gestures,
  reducedMotion,
  before,
  isNew,
}: LineProps) {
  const theme = useTheme();
  const line = useLaidOut(above);
  const glide = useGlide(useListAround().distance, line, GLIDE);
  return (
    <Parted
      testID="tile-line"
      parting={parting}
      line={index}
      slack={useSlack(line)}
      onLayout={line.onLayout}
      style={[styles.line, { gap: theme.spacing.md }]}
    >
      <CategoryTree rows={tiles} reducedMotion={reducedMotion} flat>
        {(row, category, place) => {
          const column = tiles.findIndex((tile) => tile.category.id === category.id);
          return (
            // The actions of the context menu are views beside the tile (`display: 'contents'` in
            // expo-router): on the line itself, each would take a gap.
            <Parted
              testID="tile-place"
              parting={parting}
              line={index}
              column={column}
              style={styles.place}
            >
              <Arrival
                testID="tile-arrival"
                // The one just created by its card is where its header goes: measured, it holds still.
                plays={() => isNew(category.id) && gestures.refOf(category) === undefined}
                lands={never}
                style={styles.place}
              >
                <CategoryTile
                  name={row.name}
                  count={row.count}
                  badge={row.badge}
                  expanded={row.expanded}
                  reducedMotion={reducedMotion}
                  category={category}
                  wide={tiles.length === 1}
                  glide={glide}
                  wait={Math.min(before + column, ROLLS.most) * ROLLS.step}
                  {...categoryControl(row, category, place, gestures)}
                  opens={
                    row.expanded === undefined
                      ? {
                          ...gestures.openingOf(category),
                          onGrow: () => parting.part(category.id),
                        }
                      : undefined
                  }
                />
              </Arrival>
            </Parted>
          );
        }}
      </CategoryTree>
    </Parted>
  );
}

type PanelProps = {
  /** The line it is under. */
  line: number;
  /** Undefined while its tile is folded. */
  panel: TilePanel | undefined;
  parting: Parting;
  /** Where the lines are. */
  above: LaidOut['top'];
  gestures: CategoryGestures;
  reducedMotion: boolean;
  still: boolean;
};

/** How far the shadow of a panel goes: a fold that moves cuts what is further. */
const SHADOW = 16;

/** The panel of a tile, that unfolds from under its line and pushes the lines below. */
function Panel({ panel, above, still, ...props }: PanelProps) {
  const { spacing } = useTheme();
  const place = useLaidOut(above);
  return (
    <Fold
      testID="tile-fold"
      open={panel !== undefined}
      still={still}
      gap={spacing.md}
      bleed={SHADOW}
      onLayout={place.onLayout}
    >
      {panel === undefined ? null : (
        <PanelContent {...props} panel={panel} still={still} place={place} />
      )}
    </Fold>
  );
}

type ContentProps = Omit<PanelProps, 'above' | 'panel'> & { panel: TilePanel; place: LaidOut };

/** What a tile unfolds, as wide as the shelves and edged with its colour: which of two is told. */
function PanelContent({
  line,
  panel: { root, rows },
  parting,
  place,
  gestures,
  reducedMotion,
  still,
}: ContentProps) {
  const theme = useTheme();
  const shadow = useShadow('row');
  return (
    <Parted
      testID="tile-panel"
      parting={parting}
      line={line}
      under
      slack={useSlack(place)}
      style={[
        styles.panel,
        shadow,
        {
          borderColor: categoryColour(
            root.category.display_color,
            theme.scheme,
            theme.colors.accent,
          ),
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <WholeCategory category={root.category} depth={1} first onOpen={gestures.open} />
      <CategoryRows
        rows={rows}
        gestures={gestures}
        reducedMotion={reducedMotion}
        under
        still={still}
      />
    </Parted>
  );
}

const styles = StyleSheet.create({
  // The tiles of a line are as wide as one another, and as high as the highest.
  line: {
    flexDirection: 'row',
  },
  place: {
    flex: 1,
  },
  panel: {
    borderWidth: 2,
    overflow: 'hidden',
  },
});
