// Jest draws no native item of a bar (testing.md, « Barres natives »). Each button given to the header
// of `react-native-screens` (`ui/headerIcon`) becomes a plain button inside that header, named and
// disabled as iOS is told; pressing it sends the header the event iOS sends. Each action of a menu
// (`headerMenu`) does too, those of its submenus included, all always open. Loaded by jest.config.js.
import type { ComponentType, ReactNode } from 'react';

/** A line of a menu: an action, or a submenu, which has lines of its own. */
export type NativeMenuLine = {
  title: string;
  menuId?: string;
  disabled?: boolean;
  items?: NativeMenuLine[];
};

/** What `react-native-screens` gives iOS for an item of a bar (`prepareHeaderBarButtonItems`). */
export type NativeHeaderItem = {
  type: string;
  buttonId: string;
  /** The text of a text button (`label`). */
  title?: string;
  sfSymbolName?: string;
  accessibilityLabel?: string;
  tintColor?: unknown;
  disabled?: boolean;
  sharesBackground?: boolean;
  menu?: { items: NativeMenuLine[] };
};

const actionsOf = (lines: NativeMenuLine[]): NativeMenuLine[] =>
  lines.flatMap((line) => (line.items === undefined ? [line] : actionsOf(line.items)));

type NativeHeaderProps = {
  children?: ReactNode;
  headerRightBarButtonItems?: NativeHeaderItem[];
  onPressHeaderBarButtonItem?: (event: { nativeEvent: { buttonId: string } }) => void;
  onPressHeaderBarButtonMenuItem?: (event: { nativeEvent: { menuId: string } }) => void;
};

jest.mock('react-native-screens/lib/commonjs/fabric/ScreenStackHeaderConfigNativeComponent', () => {
  const { createElement: h } = jest.requireActual<typeof import('react')>('react');
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  const { default: NativeHeader } = jest.requireActual<{
    default: ComponentType<NativeHeaderProps>;
  }>('react-native-screens/lib/commonjs/fabric/ScreenStackHeaderConfigNativeComponent');
  return {
    __esModule: true,
    default: ({ children, ...props }: NativeHeaderProps) =>
      h(
        NativeHeader,
        props,
        children,
        // Given from the right edge of the bar: turned round, they are in reading order.
        ...(props.headerRightBarButtonItems ?? [])
          .filter((item) => item.type === 'button')
          .reverse()
          .map(({ buttonId, accessibilityLabel, disabled }) =>
            h(Pressable, {
              key: buttonId,
              accessibilityRole: 'button',
              accessibilityLabel,
              accessibilityState: { disabled },
              disabled,
              onPress: () => props.onPressHeaderBarButtonItem?.({ nativeEvent: { buttonId } }),
            }),
          ),
        ...(props.headerRightBarButtonItems ?? [])
          .flatMap((item) => actionsOf(item.menu?.items ?? []))
          .map(({ menuId = '', title, disabled }) =>
            h(Pressable, {
              key: menuId,
              accessibilityRole: 'button',
              accessibilityLabel: title,
              accessibilityState: { disabled },
              disabled,
              onPress: () => props.onPressHeaderBarButtonMenuItem?.({ nativeEvent: { menuId } }),
            }),
          ),
      ),
  };
});
