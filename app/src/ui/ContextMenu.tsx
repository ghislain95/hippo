import { Link } from 'expo-router';
import type { ReactElement } from 'react';

import type { IconName } from './Icon';
import { useZoom, type Opening } from './zoom';
import { ZoomLink } from './ZoomLink';

export type MenuAction = {
  key: string;
  title: string;
  /** Under the title, small: why it is disabled. */
  subtitle?: string;
  icon: IconName;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

type Props = {
  /**
   * Its gestures, disabled while they are still to come: iOS would open an empty menu. With none for now
   * (`[]`), the row is in the same link, or it would be mounted again once they come; undefined for one
   * that never has any.
   */
  actions: MenuAction[] | undefined;
  /** Above the actions: the AI's reason on a proposal. */
  title?: string;
  /** What a touch opens by growing from the row (`ZoomLink`), which then has no `onPress`. */
  opens?: Opening;
  /**
   * The row: a single `Pressable`, which keeps its own `onPress`. Its `style` must be one plain
   * object (`StyleSheet.flatten`), never an array nor a function of `pressed`: the link passes the
   * row's props through a Radix `Slot`, which drops them on iOS, and the row loses its layout (seen
   * on the iPhone 18 Pro simulator). A pressed look is kept with `onPressIn` and `onPressOut`.
   */
  children: ReactElement;
};

/**
 * The native iOS context menu of a row, opened by a long press (explore design D4): the only use
 * of `Link.Menu`. Without `opens`, the link is there for its menu only: its own navigation is always
 * prevented, and a touch does what the row's `onPress` does (the row's handler runs first, then this
 * one). With it, the link opens the screen (cards-that-open design D2). Holds no decision: jest cannot
 * draw it, the route tests replace it by its child.
 */
export function ContextMenu({ actions, title, opens, children }: Props) {
  if (actions === undefined) {
    return opens === undefined ? children : <ZoomLink {...opens}>{children}</ZoomLink>;
  }
  const menu = menuOf(actions, title);
  return opens === undefined ? (
    <Link href="/library" asChild onPress={(event) => event.preventDefault()}>
      <Link.Trigger>{children}</Link.Trigger>
      {menu}
    </Link>
  ) : (
    <OpeningLink opens={opens} menu={menu}>
      {children}
    </OpeningLink>
  );
}

type OpeningProps = { opens: Opening; menu: ReactElement; children: ReactElement };

function OpeningLink({ opens, menu, children }: OpeningProps) {
  const { grows, href, onPress } = useZoom(opens);
  return (
    <Link href={href} asChild onPress={onPress}>
      <Link.Trigger withAppleZoom={grows}>{children}</Link.Trigger>
      {menu}
    </Link>
  );
}

/** Not a component: the link looks for `Link.Menu` itself among its children. */
function menuOf(actions: MenuAction[], title: string | undefined) {
  return (
    <Link.Menu title={title}>
      {actions.map((action) => (
        <Link.MenuAction
          key={action.key}
          icon={action.icon}
          subtitle={action.subtitle}
          destructive={action.destructive}
          disabled={action.disabled}
          onPress={action.onPress}
        >
          {action.title}
        </Link.MenuAction>
      ))}
    </Link.Menu>
  );
}
