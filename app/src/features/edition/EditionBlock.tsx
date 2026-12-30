import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import type { HeldMornings } from '@/features/offline/editions';
import { listedFollows } from '@/features/follow/view';
import { activeCount } from '@/features/offline/follows';
import type { ShownEdition } from '@/features/offline/useEditions';
import { useFollows } from '@/features/offline/useFollows';
import { ThreadGap } from '@/ui/art/InkThread';
import { ElasticReveal } from '@/ui/motion/ElasticReveal';
import { RevealColumn } from '@/ui/motion/Reveal';
import { Notice } from '@/ui/Notice';
import { useTheme } from '@/ui/theme/useTheme';
import type { Bring } from '@/ui/useBring';

import { EditionTiles } from './EditionTiles';
import { MorningEdition } from './MorningEdition';
import { PartFold } from './PartFold';
import { blockState } from './shown';
import { awaitedText, editionTexts } from './texts';

type Props = {
  now: number;
  held: HeldMornings & { edition: ShownEdition | null };
  /** « J'ai terminé » was pressed. */
  onFinished: () => void;
  /** The edition shown gave way to another, or to none, or was read on the other iPhone. */
  onChanged: () => void;
  /** For the lines of the edition (`EditionView`). */
  bring: Bring;
};

/**
 * What Aujourd'hui shows of the morning editions (RG-122, RG-124): the one of the day, or the one of
 * yesterday until it is there, under what is known of it from 05:00 (edition-redesign design D7),
 * or that alone; then the ways to the followed events (RG-128), when there is any, to the
 * previous mornings and to « Ta veille ». Nothing before any edition: the ink thread that comes before
 * the block is told here, in the column of the screen.
 */
export function EditionBlock({ now, held, onFinished, onChanged, bring }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const shown = blockState(now, held);
  const { edition: stored } = held;
  // Those the list shows, and counts.
  const follows = listedFollows(useFollows().value ?? []);
  // What is unfolded belongs to one edition; the same day may be made again.
  const version = stored === null ? null : `${stored.edition.date} ${stored.edition.made_at}`;

  const lastVersion = useRef(version);
  useEffect(() => {
    if (lastVersion.current !== null && lastVersion.current !== version) {
      onChanged();
    }
    lastVersion.current = version;
  }, [onChanged, version]);

  if (shown.kind === 'nothing') {
    return null;
  }
  return (
    <>
      <ThreadGap gap="lg" />
      <RevealColumn testID="edition" style={{ gap: theme.spacing.sm }}>
        <PartFold open={shown.kind === 'edition' && shown.awaited !== null} gap={theme.spacing.sm}>
          {shown.kind === 'edition' && shown.awaited !== null ? (
            <ElasticReveal enters={false}>
              <Notice icon="newspaper" text={awaitedText(shown.awaited, true)} />
            </ElasticReveal>
          ) : null}
        </PartFold>
        {shown.kind === 'missing' ? (
          shown.why === null ? null : (
            <ElasticReveal enters={false}>
              <Notice icon="newspaper" text={awaitedText(shown.why, false)} />
            </ElasticReveal>
          )
        ) : stored === null ? (
          <ElasticReveal enters={false}>
            <Notice icon="newspaper" text={editionTexts.gone} />
          </ElasticReveal>
        ) : (
          <MorningEdition
            key={version}
            stored={stored}
            past={shown.past}
            onFinished={onFinished}
            onReadElsewhere={onChanged}
            bring={bring}
          />
        )}
        <ElasticReveal testID="edition-ways" enters={false}>
          <EditionTiles
            follows={follows.length === 0 ? null : activeCount(follows)}
            others={shown.others}
            onOpen={(path) => router.navigate(path)}
          />
        </ElasticReveal>
      </RevealColumn>
    </>
  );
}
