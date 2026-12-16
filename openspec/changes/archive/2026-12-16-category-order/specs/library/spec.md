## MODIFIED Requirements

### Requirement: The page of a category narrows to one of its subcategories
The page of a category that has subcategories SHALL show a row with « Tout » and those directly under it, in the order of the shelves, each with its number; choosing one lists it alone with everything below it, « Tout » the whole category again. One that is no longer directly under the category SHALL give way to « Tout » (RG-51, RG-131, RG-132).

#### Scenario: A subcategory narrows the page
- **GIVEN** Dev with one item, two in Java & Spring and one in Spring Boot, under Java & Spring
- **WHEN** Java & Spring is chosen on the page of Dev, then « Tout »
- **THEN** the row reads « Tout », « Java & Spring 3 », three items are listed with « 3 éléments », then four with « 4 éléments », and the page is titled « Dev » throughout

#### Scenario: A category without subcategory has no row
- **WHEN** the page of a category without subcategory is shown
- **THEN** « Tout » is not visible

#### Scenario: A subcategory moved away gives way to the whole category
- **GIVEN** the page of Dev narrowed to Java & Spring
- **WHEN** a sync moves Java & Spring under Tech
- **THEN** « Tout » is selected and the items left in Dev are listed
