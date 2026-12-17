import { useRouter } from 'expo-router';

import type { SourceRow } from './choices';
import { sourceRowTexts } from './sources';
import { SwitchRow } from './SwitchRow';

type Props = {
  row: SourceRow;
  now: number;
  disabled: boolean;
  onChange: (on: boolean) => Promise<boolean>;
};

/** A source in the list of a topic or of the general news; its name opens its page. */
export function SourceSwitch({ row, now, disabled, onChange }: Props) {
  const router = useRouter();
  const { label, ...texts } = sourceRowTexts(row, now);
  const { feed } = row;
  return (
    <SwitchRow
      name={row.name}
      language={row.language}
      {...texts}
      label={label}
      switchLabel={row.name}
      on={row.on}
      disabled={disabled}
      onChange={onChange}
      onOpen={
        feed === null
          ? undefined
          : () => router.navigate({ pathname: '/news/feed/[id]', params: { id: String(feed.id) } })
      }
    />
  );
}
