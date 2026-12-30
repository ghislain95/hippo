import { View } from 'react-native';

import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useThemeChoice, type ThemeChoice } from '@/ui/theme/themeChoice';
import { useTheme } from '@/ui/theme/useTheme';

import { SettingsIcon } from './SettingsIcon';
import { RowWords, SettingsRow, useRowStyle } from './SettingsRow';
import { sectionTexts } from './texts';

const THEME_CHOICES: readonly SegmentOption<ThemeChoice>[] = [
  { value: 'auto', label: 'Automatique' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

/** « Apparence »: the theme, and the size of the texts, which iOS sets. */
export function AppearanceSection() {
  const theme = useTheme();
  const row = useRowStyle();
  const { choice, setChoice } = useThemeChoice();
  return (
    <RowGroup title={sectionTexts.appearance}>
      <View key="theme">
        <View style={[row, { paddingBottom: 0 }]}>
          <SettingsIcon icon="moon" colour="Violet" />
          <RowWords>
            <ThemedText>Thème</ThemedText>
          </RowWords>
        </View>
        <View style={{ padding: theme.spacing.md }}>
          <ChoiceSegment
            label={sectionTexts.appearance}
            options={THEME_CHOICES}
            selected={choice}
            onChange={setChoice}
          />
        </View>
      </View>
      <SettingsRow
        key="text-size"
        icon={<SettingsIcon icon="textformat.size" colour="Ardoise" />}
        label="Taille du texte"
        value="Suit le réglage d'iOS"
      />
    </RowGroup>
  );
}
