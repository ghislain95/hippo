import { useNavigation, type NativeStackNavigationProp } from 'expo-router';

type Routes = Record<string, object | undefined>;

export type StackNavigation<Params extends Routes = Record<string, undefined>> =
  NativeStackNavigationProp<Params>;

/**
 * The screen around, in the native stack of its tab, with what iOS tells it of its movements. `Params`:
 * those of its route, for a screen that writes them (`setParams`, on its own route even when another
 * screen is over it, where `router.setParams` would write that one's).
 */
export const useStackNavigation = <Params extends Routes = Record<string, undefined>>() =>
  useNavigation<StackNavigation<Params>>();
