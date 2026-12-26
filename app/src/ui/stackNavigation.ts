import { useNavigation, type NativeStackNavigationProp } from 'expo-router';

export type StackNavigation = NativeStackNavigationProp<Record<string, undefined>>;

/** The screen around, in the native stack of its tab, with what iOS tells it of its movements. */
export const useStackNavigation = () => useNavigation<StackNavigation>();
