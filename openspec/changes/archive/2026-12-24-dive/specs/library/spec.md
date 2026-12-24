# Delta for library

## MODIFIED Requirements

### Requirement: A list is a page named by what it was opened on
A list SHALL open over the shelves, or over « Plonger » for that of a period, in the same tab, titled by what it was opened on (a category, a type, a tag, « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », a period such as « Octobre 2025 »), and hold every item of the copy it names, private and pending ones included. Going back SHALL show the shelves, or « Plonger », as they were left (RG-11, RG-13, RG-96, RG-131, RG-152).

#### Scenario: A list holds what it names, and going back shows the shelves
- **GIVEN** items to read, in progress, read and pinned, private and pending ones among them, and Dev unfolded on the shelves
- **WHEN** « À lire », « En cours », « Épinglés », « À trier » and « Tous les éléments » are opened in turn, going back after each
- **THEN** each is titled by its name and holds exactly its items, and the shelves are shown each time with Dev still unfolded

#### Scenario: A list opened twice is stacked once
- **WHEN** « Tous les éléments » is pressed twice in a row
- **THEN** one list is shown, and going back once shows the shelves

#### Scenario: A link to the list starts afresh while the app runs
- **GIVEN** the page of Dev filtered on Épinglés and searched for `kube`, then left
- **WHEN** the link `/list` is opened
- **THEN** « Tous les éléments » holds every item, without any filter nor search

#### Scenario: A link to the list opens it over the shelves
- **WHEN** the app starts on the link `/list`
- **THEN** « Tous les éléments » is shown, and going back shows the shelves

#### Scenario: The filters narrow the list of a period
- **GIVEN** the list « Octobre 2025 » opened from « Plonger », with 34 items, 5 of them pinned, and other pinned items in other months
- **WHEN** it is filtered on Épinglés, then the filter is removed
- **THEN** it holds the 5 pinned ones, then the 34, and its title never appears among the active filters
