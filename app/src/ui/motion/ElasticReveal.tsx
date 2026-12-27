import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';

import { ElasticScope, useSlack } from './elastic';
import { Reveal, RevealColumn, useComingIn } from './Reveal';
import type { ScrolledPage } from './usePageEnd';

type Page = Pick<ScrolledPage, 'distance' | 'visible'>;

const PageContext = createContext<Page | null>(null);

type PageProps = {
  /** The page of the `RevealScope` this is in. */
  page: Page;
  /** The height of the native bar, which the top of the page goes under. */
  bar: number;
  /** As long as something among its blocks does not follow. */
  still: boolean;
  children: ReactNode;
};

/**
 * Around the blocks of a page that a fast scroll stretches, as it does the shelves (today-pile design D7):
 * from the first that moves (`ElasticReveal`, or `useSlack` for a place down the page), every one under it
 * has to follow.
 */
export function ElasticPage({ page, bar, still, children }: PageProps) {
  const { distance } = page;
  // `useSlack` counts from the top of the window, which is a bar above the page.
  const told = useDerivedValue(() => distance.get() - bar);
  // Reanimated's own never changes; its mock gives another one at each drawing.
  const [fromWindow] = useState(told);
  return (
    <ElasticScope distance={fromWindow} still={still}>
      <PageContext value={page}>{children}</PageContext>
    </ElasticScope>
  );
}

type Props = ComponentProps<typeof Reveal> & {
  /** Without it, the block is there from the first drawing, as a `RevealColumn`. */
  enters?: boolean;
  /** For the last block, when nothing above it may leave it room: it only goes down. */
  onlyDown?: boolean;
};

/**
 * A block of a page that enters (`Reveal`) and that a fast scroll moves from its place; outside an
 * `ElasticPage` it only enters. `style` is for what holds its children.
 */
export function ElasticReveal({ onlyDown = false, ...props }: Props) {
  const page = useContext(PageContext);
  return page === null ? (
    <Block {...props} />
  ) : (
    <Stretched page={page} onlyDown={onlyDown} {...props} />
  );
}

function Block({ enters = true, ...props }: Omit<Props, 'onlyDown'>) {
  return enters ? <Reveal {...props} /> : <RevealColumn {...props} />;
}

function Stretched({
  page: { distance, visible },
  onlyDown,
  style,
  onLayout,
  children,
  ...props
}: Props & { page: Page }) {
  const { into, onLayout: placed } = useComingIn();
  const height = useSharedValue(Number.NaN);
  const top = useDerivedValue(() =>
    into === null ? Number.NaN : visible.get() + distance.get() - into.get(),
  );
  const slack = useSlack({ top, height });
  // On a view of its own: the entrance moves the block itself.
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateY: onlyDown ? Math.max(slack.get(), 0) : slack.get() }],
  }));
  return (
    <Block
      {...props}
      onLayout={(event: LayoutChangeEvent) => {
        height.set(event.nativeEvent.layout.height);
        placed?.(event);
        onLayout?.(event);
      }}
    >
      <Animated.View testID="elastic-block" style={[style, moved]}>
        {children}
      </Animated.View>
    </Block>
  );
}
