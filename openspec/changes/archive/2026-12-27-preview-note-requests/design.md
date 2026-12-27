# Design

## Context

`noteAsks` refuses the requests of a link of which no text was read, and `NewAskedWebRequest` checks the question again just before it leaves. Both treat an image apart, whose only text is what the AI wrote of it.

## Decisions

### D1. An item without text, which holds a picture, is an image for its requests

A link that holds an image is a post of Reddit with its shared preview: no other link takes one (RG-154). After the analysis, `noteAsks` answers such a link. The numbers of the title and of the fiche may then leave in the question, as those of an image do; the words that only the rest of the note says still never do.

Just before the search leaves, the item is known by its texts and no longer by its kind: an item without any text can only be an image or such a post, for the requests of any other were refused when they were written. The check there reads « no text of its source » where it read « no address ». An image never has a text of its source, so nothing changes for it. The eval set of the prompt holds the same rule (`promptev/note.go`).

Rejected: reading the text of the preview into the content of the item. It would be a new extraction, and the AI already reads the picture.

### D2. A preview that comes during an immediate analysis

The item is read again when the answer comes, so a preview that arrived in between counts, though the AI did not see it. The request is then `waiting`, but nothing leaves for it: the item goes back to the queue of the night (RG-154), and only the requests of an analysed item are answered. The night reads the preview and writes the request again. If every try of the night fails, the item is `failed` with the fiche it had, and the request leaves as it was written, from the address: its question passed every check. A preview that Hippo cannot copy counts too, as a photo that it cannot copy does.

## Risks

- A post analysed with its preview before this change keeps its requests `not_sent` until it is analysed again.
- While an item waits for the night as in D2, the app may say « Réponse dans le quart d'heure ». Rare, and left as it is.
- A preview cuts a long text (RG-154): the question is written from what it shows. The question can be read above its answer.
- What the AI writes for such a post was not tried on the paid service. The prompt already asks for the requests of the note whatever the form of the item, and the case 83 of the eval set holds for a photo.
