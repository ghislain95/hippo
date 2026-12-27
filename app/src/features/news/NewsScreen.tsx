import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { RowGroup } from '@/ui/RowGroup';
import { useTheme } from '@/ui/theme/useTheme';

import { DismissedWeek } from './DismissedWeek';
import { NewsPage } from './NewsPage';
import { SourcesSide } from './SourcesSide';
import { newsTexts } from './texts';
import { TopicsSide } from './TopicsSide';

type Side = 'topics' | 'sources';

const SIDES: readonly SegmentOption<Side>[] = [
  { value: 'topics', label: newsTexts.topics },
  { value: 'sources', label: newsTexts.sources },
];

/**
 * « Ta veille » (RG-126, RG-127): the events dismissed this week (RG-133), then the same links seen
 * from the topics and from the sources.
 */
export function NewsScreen() {
  const theme = useTheme();
  const [side, setSide] = useState<Side>('topics');
  return (
    <NewsPage testID="news-screen" always={<DismissedWeek />}>
      {(choices, editable) => (
        // Its cards enter as the page opens, not each time a side is chosen.
        <EntranceScope>
          <RowGroup>
            <View style={{ padding: theme.spacing.sm }}>
              <ChoiceSegment
                label={newsTexts.sides}
                options={SIDES}
                selected={side}
                onChange={setSide}
              />
            </View>
          </RowGroup>
          {side === 'topics' ? (
            <TopicsSide choices={choices} editable={editable} />
          ) : (
            <SourcesSide choices={choices} editable={editable} />
          )}
        </EntranceScope>
      )}
    </NewsPage>
  );
}
