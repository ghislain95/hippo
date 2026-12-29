import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { Badge } from '@/ui/Badge';
import { Inked } from '@/ui/motion/Inked';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';
import { FicheLink } from './FicheLink';
import { FicheSection } from './FicheSection';
import { Lead } from './Lead';
import { Part } from './Part';
import { WarningList } from './WarningList';
import { ListPart } from './TextPart';

type Fiche = components['schemas']['FicheTechArticle'];

/**
 * A technical article (E1, E2): TL;DR, versions as badges, what changes, the details with their
 * code, each pitfall in its own box, the links; an empty list without its heading (RG-41). A
 * fragment, as every template: its parts are the children of the column of `FicheTemplate`.
 */
export function TechArticleTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  return (
    <>
      <Lead title={templateTexts.tldr} at="tldr" text={fiche.tldr} />
      {fiche.versions.length === 0 ? null : (
        <View style={[styles.badges, { gap: theme.spacing.sm }]}>
          {fiche.versions.map((version, index) => (
            <View key={index} testID="fiche-version">
              <Badge label={`${version.name} ${version.version}`} color="accent" />
            </View>
          ))}
        </View>
      )}
      <ListPart at="key_changes" title={templateTexts.keyChanges} items={fiche.key_changes} />
      {fiche.details.map((section, index) => (
        <FicheSection
          key={index}
          id={`section:${index}`}
          at={`details/${index}/body`}
          section={section}
        />
      ))}
      <ListPart
        at="pitfalls"
        title={templateTexts.pitfalls}
        items={fiche.pitfalls}
        List={WarningList}
      />
      {fiche.links.length === 0 ? null : (
        <Part id="links" title={templateTexts.links}>
          {fiche.links.map((link, index) => (
            <Inked key={index}>
              <FicheLink link={link} />
            </Inked>
          ))}
        </Part>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
