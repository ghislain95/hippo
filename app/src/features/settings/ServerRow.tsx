import { ServerReach, ServerStatus } from '@/features/health/ServerStatus';
import { serverSaid } from '@/features/health/texts';
import { useHealth } from '@/features/health/useHealth';
import { formatAgo } from '@/ui/dates';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useNow } from '@/ui/useNow';

import { SettingsIcon, UnfoldedIcon } from './SettingsIcon';
import { SettingsRow } from './SettingsRow';
import { PENDING_LABEL, PENDING_VALUE, serverTexts } from './texts';
import { UnfoldingRow } from './UnfoldingRow';

type Props = {
  /** When the last sync succeeded; null for none. */
  lastSuccessMs: number | null;
  /** How many items the copy holds; undefined until it answers. */
  items: number | undefined;
};

/**
 * « Le serveur » (bare-screens design D5): whether it answers, folded already, asked once each time Réglages
 * opens; unfolded, the last sync and what the copy holds.
 */
export function ServerRow({ lastSuccessMs, items }: Props) {
  const { sizes } = useTheme();
  const now = useNow('minute');
  const { status } = useHealth();
  // Read at once: a row that is folded would keep it to itself.
  useAnnounced(status === 'error' ? serverSaid.error.whole : null);
  return (
    <UnfoldingRow
      icon={<SettingsIcon icon="server.rack" colour="Ardoise" />}
      title={serverTexts.title}
      value={<ServerReach status={status} />}
      valueLabel={status === 'pending' ? PENDING_LABEL : serverSaid[status].short}
    >
      <ServerStatus status={status} column={sizes.chip} />
      <SettingsRow
        icon={<UnfoldedIcon icon="clock.arrow.circlepath" />}
        label={serverTexts.lastSync}
        value={lastSuccessMs === null ? serverTexts.never : formatAgo(lastSuccessMs, now)}
      />
      <SettingsRow
        icon={<UnfoldedIcon icon="iphone" />}
        label={serverTexts.items}
        value={String(items ?? PENDING_VALUE)}
        count={items}
      />
    </UnfoldingRow>
  );
}
