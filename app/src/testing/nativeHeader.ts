// Jest draws no native item of a bar (testing.md, « Barres natives »). Each button given to the header
// of `react-native-screens` (`ui/headerIcon`) becomes a plain button inside that header, named and
// disabled as iOS is told; pressing it sends the header the event iOS sends. Loaded by jest.config.js.
import type { ComponentType, ReactNode } from 'react';

/** What `react-native-screens` gives iOS for an item of a bar (`prepareHeaderBarButtonItems`). */
export type NativeHeaderItem = {
  type: string;
  buttonId: string;
  sfSymbolName?: string;
  accessibilityLabel?: string;
  tintColor?: unknown;
  disabled?: boolean;
  sharesBackground?: boolean;
};

type NativeHeaderProps = {
  children?: ReactNode;
  headerRightBarButtonItems?: NativeHeaderItem[];
  onPressHeaderBarButtonItem?: (event: { nativeEvent: { buttonId: string } }) => void;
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
      ),
  };
});
