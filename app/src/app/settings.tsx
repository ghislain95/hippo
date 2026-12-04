import { Stack, useRouter } from 'expo-router';

import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { HeaderButton } from '@/ui/HeaderButton';

export default function Settings() {
  const router = useRouter();
  return (
    <>
      <Stack.Screen
        options={{ headerRight: () => <HeaderButton label="OK" bold onPress={router.back} /> }}
      />
      <SettingsScreen />
    </>
  );
}
