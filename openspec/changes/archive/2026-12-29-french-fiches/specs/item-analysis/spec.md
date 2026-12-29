## ADDED Requirements

### Requirement: The request asks for a recipe in French
The input schema of the tool SHALL ask for French in every free text of an ingredient (name, quantity, group, note) and in the servings of a recipe, so that a content written in another language gives a recipe in French (RG-40). It SHALL ask for French in the tags and the subjects too, technical terms and proper names aside.

#### Scenario: Every text of an ingredient is asked for in French
- **GIVEN** the input schema of the tool sent with a request
- **WHEN** its `recipe` fiche is read
- **THEN** the descriptions of `servings` and of the `name`, `quantity`, `group` and `note` of an ingredient each say « en français »

#### Scenario: Tags and subjects are asked for in French
- **GIVEN** the input schema of the tool sent with a request
- **WHEN** the descriptions of `tags` and `subjects` are read
- **THEN** each says « en français sauf terme technique »

### Requirement: A translated measure is no missing fact
The check of a fiche against its source SHALL NOT count as missing a figure whose unit the fiche translates. A figure that the fiche converts instead of keeping SHALL count as missing (RG-39, RG-40).

#### Scenario: Translated measure is no lost fact
- **GIVEN** a source in English with « 350°F », « 1 1/2 cups », « 2 tbsp » and « 8 oz », and a French fiche with « 350 °F », « 1 1/2 tasse », « 2 c. à soupe » and « 8 oz »
- **WHEN** the fiche is checked against its source
- **THEN** no fact is missing
- **AND** the same fiche with « 175 °C » in place of « 350 °F » lacks one

### Requirement: The prompt eval set refuses a French fiche that keeps English or converts a measure
The prompt eval set SHALL hold contents in English whose expectations accept a fiche written in French with the measures of the source, and SHALL count as a blocking failure an ordinary word left in English, a measure converted or given a metric equivalent that the source does not give, and a technical term replaced by a French one (RG-40).

#### Scenario: Recipe in French with the measures of the source
- **GIVEN** the case of a recipe in English with « 1 cup », « 1 lb », « 8 oz » and « 425 °F »
- **WHEN** the fiche says « 1 tasse », « 1 lb », « 8 oz » and « 425 °F », all its ingredients in French
- **THEN** the case passes
- **AND** the same fiche with « garlic powder », « 2 tbsp », « 1 livre », « 1 tasse (120 g) » or « 425 °F (220 °C) » is refused

#### Scenario: Other contents in English
- **GIVEN** the cases of the caption of a reel and of a household tip, both in English
- **WHEN** the fiche is in French with the measures of the source
- **THEN** the case passes
- **AND** the same answer with one measure converted, one tag or one subject in English is refused

#### Scenario: Technical terms stay in English
- **GIVEN** the case of a technical article in English about a circuit breaker
- **WHEN** the fiche keeps « circuit breaker », « feature flag » and « dead letter queue » among French words, a French explanation beside them or not
- **THEN** the case passes
- **AND** the same fiche with only « disjoncteur », or with « warehouse », is refused
