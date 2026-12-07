import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { Badge } from '@/ui/Badge';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';
import { FicheLink } from './FicheLink';
import { FicheSection } from './FicheSection';
import { LeadBox } from './LeadBox';
import { SectionTitle } from './SectionTitle';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheTechArticle'];

/**
 * A technical article (E1, E2): TL;DR, versions as badges, what changes, the details with their
 * code, pitfalls and links; an empty list without its heading (RG-41).
 */
export function TechArticleTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <LeadBox title={templateTexts.tldr} text={fiche.tldr} />
      {fiche.versions.length === 0 ? null : (
        <View style={[styles.badges, { gap: theme.spacing.sm }]}>
          {fiche.versions.map((version, index) => (
            <View key={index} testID="fiche-version">
              <Badge label={`${version.name} ${version.version}`} color="accent" />
            </View>
          ))}
        </View>
      )}
      {fiche.key_changes.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.keyChanges} />
          <TextList items={fiche.key_changes} />
        </View>
      )}
      {fiche.details.map((section, index) => (
        <FicheSection key={index} section={section} />
      ))}
      {fiche.pitfalls.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.pitfalls} />
          <TextList items={fiche.pitfalls} />
        </View>
      )}
      {fiche.links.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.links} />
          {fiche.links.map((link, index) => (
            <FicheLink key={index} link={link} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
