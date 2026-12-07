import { Link } from 'expo-router';
import type { ReactElement } from 'react';

import type { IconName } from './Icon';

export type MenuAction = {
  key: string;
  title: string;
  icon: IconName;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

type Props = {
  actions: MenuAction[];
  /** Above the actions: the AI's reason on a proposal. */
  title?: string;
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
 * of `Link.Menu`. The link is there for its menu only: its own navigation is always prevented, and
 * a touch does what the row's `onPress` does (the row's handler runs first, then this one). Holds
 * no decision: jest cannot draw it, the route tests replace it by its child.
 */
export function ContextMenu({ actions, title, children }: Props) {
  if (actions.length === 0) {
    return children;
  }
  return (
    <Link href="/library" asChild onPress={(event) => event.preventDefault()}>
      <Link.Trigger>{children}</Link.Trigger>
      <Link.Menu title={title}>
        {actions.map((action) => (
          <Link.MenuAction
            key={action.key}
            icon={action.icon}
            destructive={action.destructive}
            disabled={action.disabled}
            onPress={action.onPress}
          >
            {action.title}
          </Link.MenuAction>
        ))}
      </Link.Menu>
    </Link>
  );
}
