# Proposal

Backlog: E10-18, new (epic « Refonte visuelle », from daily use).

Rules: RG-62, RG-75, RG-76, RG-79, RG-90, RG-96, RG-100, RG-101, RG-102, RG-131, RG-137, RG-151, RG-152. RG-75, RG-76, RG-101 and RG-131 made precise (wording proposed in `design.md`) · ADRs: ADR-0017, ADR-0018, ADR-0051. No new ADR, no new RG number: RG-157, ADR-0060 and migration 00040 stay free.

## Why

On 26 December 2026, Ghislain said: « je me suis retrouvé plusieurs fois à devoir rouvrir une fiche que j'avais déjà lue, juste j'étais pas allé jusqu'au bout et du coup ça disait que je l'avais pas lue ».

Today a fiche is « Lu » only from 95 % of its scroll. Left before, it is « En cours »: a percentage instead of a check in the lists, and a card in « Reprendre la lecture » that nothing removes but reading the fiche to its end, or marking it from its menu.

## What Changes

- **A fiche opened is read.** From its opening, and so once it is left however it is left (back, a gesture, another tab, the app put aside or killed), it is shown « Lu » wherever the app says where an item stands: check, muted title, label, filter « Lu ». No delay and no share of the scroll is asked.
- **Its place is kept.** Left in the middle, it stays in « Reprendre la lecture » and in « En cours », with its percentage beside its check, and its fiche still offers « Reprendre à N % ». Read to its end, or left at its very top (what rounds to 0 %), it has no place to go back to, and is in neither.
- **« Reprendre la lecture » is removed by a swipe**, to either side, by a long press and by VoiceOver: « Ne plus reprendre ». A message says it, with « Annuler », which gives the place back. The long press gives the other actions of an item too, « Marquer comme non lu » among them.
- **« Marquer comme non lu » is offered as soon as the fiche is open**: a fiche opened by mistake goes back to « À lire » from its own menu, before it is even left. « Ne plus reprendre » is there too, for a fiche with a place kept.
- **« En cours » in the library** keeps its access, its number and its filter. It now means « a place is kept »: its items are read ones, and « Lu » holds them too.

**Inside a fiche**, what follows the reading does not change: « Lu ✓ » under the text still says that its end was reached, or that the user said he is done with it, and the header still says the percentage until then.

**The fiches « En cours » today** are shown « Lu » at once, with their place, when the app is updated. Nothing is rewritten, on the server nor on the iPhone.

### How: the server already knows

The server keeps three states of reading. The middle one, `in_progress`, is exactly « opened, end not reached ». It is what tells a fiche left in the middle from one that was finished, or that the user removed from « Reprendre ». So the change is what the app *says* of it: read, with a place when there is one. Neither the server, the contract nor the schema of the copy changes. The queue gains one write, made of the two it already sends (« Non lu », then a position), for « Annuler »: without it, undoing « Ne plus reprendre » would lose the place.

**What it means on the server.** An item opened and left before its end stays `in_progress` there, `read_at` null, and `GET /api/items?read_status=read` leaves it out. Nothing but the app reads that state today: no export, no figure, no widget, no notification. Whatever reads it later must take « not `to_read` » as read; the glossary will say so.

The other way, writing `read` when a fiche is left, was looked at and refused: a fiche read at 40 % because it was left there, one marked « Lu » at 40 % by hand last week, and one finished then opened again at 40 %, would all be the same row. The last two would come back in « Reprendre » and « En cours », although the user said they were done with them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `today`: what « Reprendre la lecture » and the scene show; « Lu » and the percentage on a card.
- `item-gestures`: « Reprendre la lecture » swipes and has a menu; the item that comes back up still has neither.
- `item-fiche`: a fiche opened is read; its place is recorded as soon as it has one; the menu of a fiche opened; the offer to resume.
- `library`, `library-shelves`, `dive`: a row, a card, the filters « En cours » and « Lu », the number of « En cours ».
- `card-opening`: what is under a fiche opened and not scrolled.
- `offline-cache`: which items the copy lists as read, as in progress, and as the one to resume.

## Non-goals

- Any change of the server, the contract, the schema of the queue or of the copy, the prompt or a fiche schema.
- A delay or a share of the scroll before a fiche is read: the option Ghislain chose has neither.
- A limit of age or of number on « Reprendre la lecture » or « En cours »: RG-101 has none.
- A swipe on the rows of the library, on « Remonté à la surface », buttons under « Reprendre la lecture », or a choice of its sides in Réglages.
- Another meaning for « Lu ✓ » at the end of a fiche or for the percentage of its header.
- The date a fiche was read (`read_at`), which no screen and no export shows.

## Impact

- **AI cost**: none. **Private items**: a private item is read, resumed and removed like any other; nothing of it goes anywhere new (RG-11, RG-12), and a test says so.
- **Persisted data, migration, API contract, prompt, fiche schemas**: none.
- **`user_id`** (RG-90): no query is added on the server.
- **Requests**: one more reading write at the first scroll of a fiche opened for the first time, the one that puts it in « Reprendre la lecture » before the fiche is closed.
- **An older app, or a second iPhone not updated**, still says « En cours » for the same data: nothing is lost either way.
- **Dependencies**: none. The app is not rebuilt natively.
- **Other sessions**: `library` and `edition` folders are touched as little as possible (`ItemRow`, `itemText`); `news-cards` changes `card-opening` at the same time.
- **User QA: yes**, by daily use; the parent session looks at it on the simulator first.

## Decided by Ghislain

On 26 December 2026, among three options: « Dès que tu la quittes — « Reprendre » garde ta place dans une fiche laissée au milieu, sans la dire non lue, et un glissé l'enlève. Risque : une fiche ouverte par erreur devient lue ; « Non lue » la remet. »

## Taken alone, to confirm

1. A fiche opened and left without scrolling is read and is not in « Reprendre »: it has no place in the middle.
2. Once a card is removed from « Reprendre », the fiche left in the middle before it takes its place, as RG-101 says today, however old. The first days, those left « En cours » for weeks may come one after the other; « Bibliothèque › En cours » lists them all.
3. The words « Ne plus reprendre », on the model of « Ne plus épingler », and the message « Plus à reprendre. ».
4. The long press and VoiceOver on « Reprendre », and « Ne plus reprendre » in the menu of the fiche: no action is ever a swipe only (RG-137).
5. « Annuler » dates the place of the moment it is given back: the fiche is then the first in « Reprendre ».
