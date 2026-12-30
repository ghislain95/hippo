import Constants from 'expo-constants';

import { RowGroup } from '@/ui/RowGroup';

import { ExportRow } from './ExportRow';
import { ServerRow } from './ServerRow';
import { SettingsIcon } from './SettingsIcon';
import { SettingsRow } from './SettingsRow';
import { PENDING_VALUE, sectionTexts } from './texts';

type Props = {
  /** When the last sync succeeded; null for none. */
  lastSuccessMs: number | null;
  /** How many items the copy holds; undefined until it answers. */
  items: number | undefined;
};

/** « Application »: the export, the server and the version. */
export function ApplicationSection(copy: Props) {
  return (
    <RowGroup title={sectionTexts.application}>
      <ExportRow key="export" />
      <ServerRow key="server" {...copy} />
      <SettingsRow
        key="version"
        icon={<SettingsIcon icon="info.circle" colour="Bleu canard" />}
        label="Version"
        value={Constants.expoConfig?.version ?? PENDING_VALUE}
      />
    </RowGroup>
  );
}
