import { createContext, use, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

const DrawnOutContext = createContext<SharedValue<number> | null>(null);

/** Given by a deck to what is drawn in a card: how much it is out of the pile that steps aside, or back in it. */
export const DrawnOutScope = DrawnOutContext.Provider;

/** What a card says once it is drawn out of the pile (`CardDeck`): it comes with it, and is whole anywhere else. */
export function DrawnOut({ children, testID }: { children: ReactNode; testID?: string }) {
  const out = use(DrawnOutContext);
  const seen = useAnimatedStyle(() => ({ opacity: out === null ? 1 : out.get() }));
  return (
    <Animated.View testID={testID} style={seen}>
      {children}
    </Animated.View>
  );
}
