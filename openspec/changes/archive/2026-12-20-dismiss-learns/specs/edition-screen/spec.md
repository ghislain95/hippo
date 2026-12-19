## ADDED Requirements

### Requirement: A section shows what the AI set aside as close to a dismissal
A section with close events SHALL end, under the line of its dismissed events, with « 1 proche de ce que tu as écarté · Voir » or « N proches de ce que tu as écarté · Voir ». « Voir » SHALL show each, with its articles, media and titles, each opening its link, and « Ressemble à : <titre> », the event it resembles, unless the server answered it without any; no swipe, menu nor screen of the event. They SHALL count in neither the events, the minutes nor the unread of the edition (RG-122, RG-140).

#### Scenario: The close events of a section are behind one line
- **GIVEN** an edition whose tech watch holds three events and two close events
- **WHEN** Aujourd'hui is shown, then « Voir » is touched
- **THEN** « Ta veille » shows three lines and « 2 proches de ce que tu as écarté · Voir », then the two close events with their articles and « Ressemble à : » followed by the title of their dismissed event

#### Scenario: A close event has no action but its links
- **GIVEN** the close events of a section shown
- **WHEN** a close event is swiped, pressed long, and one of its articles touched
- **THEN** the swipe and the long press do nothing, and the article opens its link

#### Scenario: A section without close events has no such line
- **GIVEN** an edition without close events
- **WHEN** Aujourd'hui is shown
- **THEN** no « proche de ce que tu as écarté » is visible

#### Scenario: Close events change no count
- **GIVEN** an edition of five events and two close events
- **WHEN** Aujourd'hui is shown
- **THEN** the summary says « 5 événements »

#### Scenario: An empty section keeps its close line
- **GIVEN** an edition whose tech watch holds no event and one close event
- **WHEN** Aujourd'hui is shown
- **THEN** « Ta veille » says « Rien d'utile à tes thèmes. » and « 1 proche de ce que tu as écarté · Voir »

#### Scenario: An edition without events still shows its close events
- **GIVEN** an edition without any event, with one close event of the general news
- **WHEN** Aujourd'hui is shown
- **THEN** « Un jour calme : rien à raconter. » is shown, then « Actualités », « Rien de marquant. » and « 1 proche de ce que tu as écarté · Voir », then « Ta veille » and « Rien d'utile à tes thèmes. », without « J'ai terminé »

### Requirement: A dismissal is put back from its close event while its edition is on the iPhone
Under a close event, « Remettre » SHALL put back the dismissed event it resembles, through the queue, offline too, when the edition of that event is in the copy and the event still dismissed; it SHALL say « Remis » once put back, and be absent when that edition is not in the copy (RG-102, RG-124, RG-133, RG-140).

#### Scenario: A dismissal is put back from a close event
- **GIVEN** a close event of 17 December 2026 that resembles a dismissed event of 16 December, held in the copy
- **WHEN** « Remettre » is touched under the close event
- **THEN** a mark `{"dismissed":false}` is queued for the event of 16 December, « Remis » is shown, and the close event stays where it is

#### Scenario: A dismissal whose edition is gone is not offered
- **GIVEN** a close event that resembles an event of an edition no longer in the copy
- **WHEN** its section's close events are shown
- **THEN** « Ressemble à : » and the title are shown, without « Remettre »

#### Scenario: A close event without its dismissed event shows no resemblance
- **GIVEN** a close event answered with `dismissed` null
- **WHEN** its section's close events are shown
- **THEN** its articles are shown, without « Ressemble à » nor « Remettre »

### Requirement: Hippo proposes less room under Ta veille
Under the tech watch of the latest edition of Aujourd'hui, a line SHALL propose the first topic of the proposals the copy holds: « Moins de place pour « <thème> » ? », then « Tu as écarté N de ses événements ces 7 jours. », with « Moins » and « Non merci ». Each SHALL be sent at once, online only; once answered, the line SHALL leave, and a failure SHALL say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » and keep it (RG-141).

#### Scenario: A topic is given less room from the edition
- **GIVEN** a copy whose proposals hold « Java et JVM » with 3 dismissed events
- **WHEN** Aujourd'hui is shown, and « Moins » is touched
- **THEN** the line said « Moins de place pour « Java et JVM » ? » and « Tu as écarté 3 de ses événements ces 7 jours. », `{"weight":"less"}` was sent for that topic, and the line is gone once the server answered

#### Scenario: A proposal is declined from the edition
- **GIVEN** a copy whose proposals hold « Java et JVM »
- **WHEN** « Non merci » is touched
- **THEN** `{"decline_less":true}` was sent for that topic, and the line is gone once the server answered

#### Scenario: A proposal without network stays
- **GIVEN** a copy whose proposals hold a topic, and a server that does not answer
- **WHEN** « Moins » is touched
- **THEN** « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » is shown, the line is still there, and nothing is queued

#### Scenario: A previous morning shows no proposal
- **GIVEN** a copy whose proposals hold a topic
- **WHEN** the edition of two days before is opened
- **THEN** no proposal is shown

#### Scenario: Two proposals show one line at a time
- **GIVEN** a copy whose proposals hold two topics
- **WHEN** « Non merci » is touched for the first
- **THEN** the line names the second once the server answered

#### Scenario: The proposal is usable with VoiceOver
- **GIVEN** a proposal shown
- **WHEN** VoiceOver reaches it
- **THEN** its sentence is read whole, then « Moins » and « Non merci » as two buttons
