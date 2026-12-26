# item-fiche Delta

## ADDED Requirements

### Requirement: What the note adds is said at the top of the fiche
Under the line that says what the AI read, and above the content, the fiche SHALL show what the capture note adds, whole at any text size, in a tinted block that starts with the words « Noté par toi : ». Without addition nothing SHALL show in its place. It is read from the copy, also offline (RG-45, RG-97, RG-145, RG-155).

#### Scenario: What the note adds is between the origin and the content
- **GIVEN** a link with a fiche whose `note_added` is « Fictor déjà testé, trop lent sur ton portable. »
- **WHEN** its fiche is opened, the sync state offline
- **THEN** « Noté par toi : Fictor déjà testé, trop lent sur ton portable. » is visible under « Écrit par l'IA d'après la page » and above the first part of its content

#### Scenario: VoiceOver reads the addition as one text
- **GIVEN** the same fiche
- **WHEN** VoiceOver reaches the block
- **THEN** it reads « Noté par toi : Fictor déjà testé, trop lent sur ton portable. » at once, and the block is not a heading

#### Scenario: A fiche without addition shows no block
- **GIVEN** a link with a capture note, annotations and a fiche, whose `note_added` is null
- **WHEN** its fiche is opened
- **THEN** « Noté par toi : » is not shown, and « Noté par toi » is still the heading above « Mes annotations » and « Note de capture »

#### Scenario: An item kept before the update shows neither text
- **GIVEN** an item of the copy that an older server answered, without `note_added` nor `note_left_out`
- **WHEN** its fiche is opened
- **THEN** the fiche is shown whole, without « Noté par toi : » nor « Laissé de côté »

### Requirement: What the note left out is one line after the fiche
After the last section of the content and before « Lu ✓ », the fiche SHALL show, under a thin rule, « Laissé de côté à ta demande : » and what the capture note left out, then where it still is: « La transcription garde tout. » when the copy holds a transcript of the item that its fiche was written from, « Ton image garde tout. » for an image, « L'original garde tout. » otherwise. The line SHALL NOT count in the reading position, nor have a line in the « Sommaire » (RG-75, RG-76, RG-149, RG-155).

#### Scenario: A reel says that its transcript keeps everything
- **GIVEN** a reel with its transcript and a fiche, whose `note_left_out` is « le bootcamp »
- **WHEN** its fiche is opened
- **THEN** « Laissé de côté à ta demande : le bootcamp. La transcription garde tout. » is visible after its last section and above « Lu ✓ »

#### Scenario: A page and an image say what keeps everything
- **GIVEN** a link without transcript, a reel listened to only after its fiche was written, and an image, each with a fiche and the same `note_left_out`
- **WHEN** each is opened
- **THEN** the first two end with « L'original garde tout. », and the image with « Ton image garde tout. »

#### Scenario: A line that was cut has one sign at its end
- **GIVEN** a link whose `note_left_out` ends with « … »
- **WHEN** its fiche is opened
- **THEN** « … L'original garde tout. » is visible, without a full stop after « … »

#### Scenario: Nothing left out shows no line
- **GIVEN** a link with a capture note and a fiche, whose `note_left_out` is null
- **WHEN** its fiche is opened
- **THEN** « Laissé de côté » is not shown, and there is no rule in its place

#### Scenario: The line changes neither the position nor the table of contents
- **GIVEN** a fiche of three sections, with a `note_left_out` and a `note_added`
- **WHEN** it is scrolled to the end of its last section, then its « Sommaire » opened
- **THEN** the position shown is 100 %, and the « Sommaire » lists its three sections and what is below, neither « Noté par toi : » nor « Laissé de côté »
