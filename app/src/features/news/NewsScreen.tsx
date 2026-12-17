import { useState } from 'react';
import { View } from 'react-native';

import { SettingsSection } from '@/features/settings/SettingsSection';
import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { useTheme } from '@/ui/theme/useTheme';

import { NewsPage } from './NewsPage';
import { SourcesSide } from './SourcesSide';
import { newsTexts } from './texts';
import { TopicsSide } from './TopicsSide';

type Side = 'topics' | 'sources';

const SIDES: readonly SegmentOption<Side>[] = [
  { value: 'topics', label: newsTexts.topics },
  { value: 'sources', label: newsTexts.sources },
];

/** « Ta veille » (RG-126, RG-127): the same links seen from the topics and from the sources. */
export function NewsScreen() {
  const theme = useTheme();
  const [side, setSide] = useState<Side>('topics');
  return (
    <NewsPage testID="news-screen">
      {(choices, editable) => (
        <>
          <SettingsSection>
            <View style={{ padding: theme.spacing.sm }}>
              <ChoiceSegment
                label={newsTexts.sides}
                options={SIDES}
                selected={side}
                onChange={setSide}
              />
            </View>
          </SettingsSection>
          {side === 'topics' ? (
            <TopicsSide choices={choices} editable={editable} />
          ) : (
            <SourcesSide choices={choices} editable={editable} />
          )}
        </>
      )}
    </NewsPage>
  );
}
