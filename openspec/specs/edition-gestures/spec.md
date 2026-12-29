# edition-gestures Specification

## Purpose
The swipes, the long-press menu and the VoiceOver actions on an event of an edition, what each action does and how it can be undone, and the user's choice of the action of each side, kept on the server for all his iPhones (RG-133, RG-134).

## Requirements

### Requirement: The swipe setting is read from the server
`GET /api/news/gestures` SHALL answer `200` with the action of each side, `right` and `left`, each one of `read`, `keep`, `follow`, `dismiss` or `none`; a user who never changed it SHALL get `right` `read` and `left` `dismiss`. The answer SHALL forbid any cache to store it (RG-90, RG-134).

#### Scenario: A user who never chose gets the defaults
- **GIVEN** a new user
- **WHEN** the user reads the swipe setting
- **THEN** the answer is `200` with `{"right":"read","left":"dismiss"}` and `Cache-Control: no-store`

### Requirement: The swipe setting is changed whole
`PUT /api/news/gestures` SHALL take both sides and answer `200` with the setting stored; the same action MAY be on both sides. A body without one side, with an action that is not one of the five, or with an undeclared member SHALL be refused `400` with type `about:blank`, and the setting left as it was (RG-134).

#### Scenario: A setting is changed then read again
- **GIVEN** a user with the defaults
- **WHEN** the user sends `{"right":"keep","left":"none"}`, then reads the setting
- **THEN** both answers are `{"right":"keep","left":"none"}`

#### Scenario: A setting that breaks the contract is refused
- **GIVEN** a user whose setting is `{"right":"follow","left":"dismiss"}`
- **WHEN** the user sends `{"right":"read"}`, `{"right":"archive","left":"none"}`, then `{"right":"read","left":"none","up":"keep"}`
- **THEN** the three answers are `400` with type `about:blank`, and the setting is still `{"right":"follow","left":"dismiss"}`

### Requirement: The swipe setting of another user is out of reach
The swipe setting SHALL be read and changed for the authenticated user only (RG-90).

#### Scenario: Two users have their own setting
- **GIVEN** two users, the second with `{"right":"keep","left":"follow"}`
- **WHEN** the first sends `{"right":"none","left":"none"}`, then each reads the setting
- **THEN** the first reads `{"right":"none","left":"none"}`, and the second still `{"right":"keep","left":"follow"}`

### Requirement: A swipe beyond a third of the line does the action of its side
In the list of an edition, a line swiped to the right or to the left SHALL show, under it, the colour, the icon and the name of the action of that side; released beyond a third of the line's width it SHALL do that action, and released before, nothing. A line that slides out before its action, taken again by the finger on its way, SHALL follow it, the action left undone until another release; taken away with its screen on its way, it SHALL do it. An action that could not be done SHALL bring its line back, but not from under a finger that took it again. Each time the finger crosses that third, either way, the iPhone SHALL give a light haptic tap, as in Mail (E5-10). A side whose action is `none` SHALL not move. The action SHALL be the one the copy holds for that side, the defaults while it holds none (RG-134).

#### Scenario: A swipe to the right marks the event read
- **GIVEN** the default setting, and an unread event
- **WHEN** its line is swiped to the right beyond a third of its width and released
- **THEN** « Lue » was shown under it in the accent colour, and the event is read, at its place, its title grey

#### Scenario: A short swipe does nothing
- **GIVEN** an unread event
- **WHEN** its line is swiped to the right over a quarter of its width and released
- **THEN** the line comes back, the event is still unread, and nothing was queued

#### Scenario: A side set to none does not move
- **GIVEN** the setting `{"right":"read","left":"none"}`
- **WHEN** a line is swiped to the left
- **THEN** the line does not move, and nothing was queued

#### Scenario: The setting of the other iPhone is used
- **GIVEN** a copy whose setting is `{"right":"follow","left":"dismiss"}`, as the other iPhone chose it
- **WHEN** a line is swiped to the right beyond a third
- **THEN** « Suivre » was shown, and the event is followed

#### Scenario: Crossing the third gives a haptic tap each way
- **GIVEN** an unread event
- **WHEN** its line is swiped to the right over a fifth of its width, then two fifths, then three fifths, then back to a fifth, and released
- **THEN** a light tap was given when it passed two fifths and another when it came back to a fifth, and the event is still unread

#### Scenario: A short swipe gives no tap
- **GIVEN** an unread event
- **WHEN** its line is swiped to the right over a quarter of its width and released
- **THEN** no tap was given

#### Scenario: A side that does not move gives no tap
- **GIVEN** the setting `{"right":"read","left":"none"}`
- **WHEN** a line is swiped to the left over three fifths of its width
- **THEN** no tap was given

#### Scenario: A line caught again on its way out does nothing yet
- **GIVEN** a line whose action takes it out of its list, released beyond the third, and still sliding out
- **WHEN** a finger takes it again, holds it, brings it back and releases it, then swipes it beyond the third once more
- **THEN** nothing was done while it was held nor when it came back, and the action is done once, after the last release

#### Scenario: A refused action does not take the line from the finger
- **GIVEN** a line out of the screen, its action not answered yet
- **WHEN** a finger takes the line again, then the action is refused
- **THEN** the line stays under the finger, and another release beyond the third does its action

#### Scenario: A line taken away on its way out does its action
- **GIVEN** a line whose action takes it out of its list, released beyond the third, and still sliding out
- **WHEN** its screen is left
- **THEN** its action is done, once

### Requirement: Each action toggles what the event already is
« Lue » SHALL make an unread event read and a read one unread (« Non lue »); « Garder » SHALL keep the article proposed (RG-125) of an event not kept, and undo the keeping of one kept from this edition (« Ne plus garder »); « Suivre » SHALL follow an event not followed and stop one followed (« Ne plus suivre »); « Pas pour moi » SHALL dismiss it (RG-123, RG-125, RG-128, RG-133).

#### Scenario: A read event is made unread by the same swipe
- **GIVEN** the default setting, and a read event
- **WHEN** its line is swiped to the right beyond a third
- **THEN** « Non lue » was shown, and the event is unread

#### Scenario: A swipe keeps the article proposed
- **GIVEN** the setting `{"right":"keep","left":"dismiss"}`, an event whose article proposed is of « La Dune », and a server that answers
- **WHEN** its line is swiped to the right beyond a third
- **THEN** the server received one capture of the link of « La Dune », with the source `rss`, and the line shows « Gardée »

#### Scenario: A swipe on a followed event stops it
- **GIVEN** the setting `{"right":"follow","left":"dismiss"}`, and a next step of « Tu suis »
- **WHEN** its line is swiped to the right beyond a third
- **THEN** « Ne plus suivre » was shown, and its follow is stopped

#### Scenario: A swipe dismisses an event
- **GIVEN** the default setting, and an unread general event
- **WHEN** its line is swiped to the left beyond a third
- **THEN** « Pas pour moi » was shown in grey, the line left the list, and the event is read and dismissed

### Requirement: Each action says what it did, with « Annuler »
After an action, a message SHALL say what it did, above the tab bar or, on the screen of an event, above its floating bar (`floating-bars`), with « Annuler », for 5 seconds, or 10 while VoiceOver runs, and SHALL be announced: « Lue. », « Non lue. », « Gardée : <média>, fiche la nuit prochaine. », « Gardée : <média>, sans fiche. », or, without network, « Gardée : <média>, avec sa fiche. Partira au retour du réseau. » and « Gardée : <média>, sans fiche. Partira au retour du réseau. », « Plus gardée. », « Suivie. », « Plus suivie. », « Écartée. Les prochaines éditions en tiendront compte. » for an event that can weigh, « Écartée. » for one that is followed or whose articles all refuse the AI. « Annuler » SHALL bring the event back to what it was before the action, but for a dismissal made on the cards, whose card « Annuler » brings back in front: it is read, as any card in front (RG-123, RG-125, RG-128, RG-133, RG-134).

#### Scenario: A dismissal is undone
- **GIVEN** an unread event
- **WHEN** it is dismissed by a swipe, then « Annuler » is pressed within 5 seconds
- **THEN** « Écartée. Les prochaines éditions en tiendront compte. » was shown, and the event is back at its place, unread and not dismissed

#### Scenario: A dismissal that cannot weigh says less
- **GIVEN** a next step of « Tu suis », and an event whose articles all refuse the AI
- **WHEN** each is dismissed by a swipe
- **THEN** « Écartée. » is shown each time, without « Les prochaines éditions en tiendront compte. »

#### Scenario: A keeping without network says so
- **GIVEN** the setting `{"right":"keep","left":"dismiss"}`, an event whose proposed article is of La Dune, another told only by Le Cap, which refuses the AI, and a server that does not answer
- **WHEN** the line of each is swiped to the right beyond a third
- **THEN** « Gardée : La Dune, avec sa fiche. Partira au retour du réseau. », then « Gardée : Le Cap, sans fiche. Partira au retour du réseau. » are shown, each with « Annuler »

#### Scenario: A follow is undone by stopping it
- **GIVEN** the setting `{"right":"follow","left":"dismiss"}`, and an event not followed
- **WHEN** its line is swiped to the right, then « Annuler » pressed
- **THEN** « Suivie. » was shown, and the event offers « Suivre » again

#### Scenario: The message goes away
- **GIVEN** an event marked read by a swipe
- **WHEN** 5 seconds pass
- **THEN** « Lue. » and « Annuler » are no longer shown, and the event is still read

### Requirement: An impossible action does nothing and says why
An action that cannot be done SHALL change nothing, queue nothing, and say why, without « Annuler »: « Pas de suivi possible : ses médias refusent l'IA. »; « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. »; « Déjà dans ta bibliothèque. » for a page captured otherwise; « Rien à annuler ici : supprime l'élément depuis sa fiche. » for an item kept that « Annuler » could no longer remove; « Annulation impossible : serveur injoignable. Réessaie avec le réseau. » for an item kept and sent, without network (news-keep); « Rien à garder dans cet événement. » when no article can be kept (RG-125, RG-128, RG-134).

#### Scenario: An event of media that refuse the AI is not followed
- **GIVEN** the setting `{"right":"follow","left":"dismiss"}`, and an event whose articles are all `link_only`
- **WHEN** its line is swiped to the right beyond a third
- **THEN** « Pas de suivi possible : ses médias refusent l'IA. » is shown, and nothing was queued

#### Scenario: A page already in the library is not kept again
- **GIVEN** the setting `{"right":"keep","left":"dismiss"}`, and an event whose page was captured from the share sheet
- **WHEN** its line is swiped to the right beyond a third
- **THEN** « Déjà dans ta bibliothèque. » is shown, and no capture was queued

#### Scenario: An item with its fiche is not removed by a swipe
- **GIVEN** the setting `{"right":"keep","left":"dismiss"}`, and an event whose item, kept from it, has a fiche
- **WHEN** its line is swiped to the right beyond a third
- **THEN** « Rien à annuler ici : supprime l'élément depuis sa fiche. » is shown, and no `DELETE` was sent

#### Scenario: Ten follows leave no room for a swipe
- **GIVEN** the setting `{"right":"follow","left":"dismiss"}`, and ten active follows
- **WHEN** a line is swiped to the right beyond a third
- **THEN** « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » is shown, and nothing was queued

### Requirement: A long press gives every action
A long press on a line SHALL open the native menu with « Ouvrir », « Marquer lue » or « Marquer non lue », « Garder » or « Ne plus garder », « Suivre » or « Ne plus suivre », and « Pas pour moi », whatever the setting; each SHALL do what its swipe does, and say it the same way (RG-134).

#### Scenario: The menu dismisses an event when no side does
- **GIVEN** the setting `{"right":"none","left":"none"}`, and an unread event
- **WHEN** « Pas pour moi » is chosen in the menu of its line
- **THEN** the event is dismissed, and « Écartée. » is shown with « Annuler »

#### Scenario: The menu names the current state
- **GIVEN** a read event, followed
- **WHEN** the menu of its line is opened
- **THEN** it holds « Ouvrir », « Marquer non lue », « Garder », « Ne plus suivre » and « Pas pour moi »

### Requirement: VoiceOver reaches every action without a swipe
Each line SHALL be one button that opens the event, whose custom actions are those of the menu but « Ouvrir », in the same order and with the same names (RG-134).

#### Scenario: A line offers its actions to VoiceOver
- **GIVEN** an unread event not kept nor followed
- **WHEN** its line is read by its role
- **THEN** it is a button whose actions are « Marquer lue », « Garder », « Suivre » and « Pas pour moi », and activating « Marquer lue » makes it read

### Requirement: The setting of the edition swipes the lines of an edition only
Swipes by the setting of the edition, the menu and the VoiceOver actions of an event SHALL be offered on the lines of an edition, in Aujourd'hui and in a previous morning, and nowhere else; the cards of « À lire » follow their own setting (`item-gestures`), never this one. An edition answered by a server that gives no identifier to its events SHALL offer neither read, unread nor « Pas pour moi », and its lines still open (RG-134, RG-137).

#### Scenario: A previous morning is swiped too
- **GIVEN** the edition of 15 December, opened from « Matins précédents »
- **WHEN** an event is swiped to the left beyond a third
- **THEN** it is dismissed

#### Scenario: À lire does not use the setting of the edition
- **GIVEN** a copy whose setting of the edition is `{"right":"dismiss","left":"none"}` and that holds no setting of « À lire », and two items in « À lire »
- **WHEN** the first card is swiped to the right beyond a third, then the next card to the left beyond a third
- **THEN** « Lu » was shown and the first item is read, then « Épingler » was shown and the second item is pinned

#### Scenario: An older server offers no mark
- **GIVEN** an edition whose events have no `id`
- **WHEN** the menu of a line is opened
- **THEN** it holds neither « Marquer lue » nor « Pas pour moi », and « Ouvrir » opens the event
