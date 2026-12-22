# reel-screen Specification

## Purpose
Describes how the screen of a public Instagram reel is read, just before its analysis: which items are looked at and never a private one, the decoding of the video on the NAS in a bounded child process, how the analysis model chooses the pictures then reads them, the cover of a reel without video, what leaves the NAS, the bounds of time and size, the reservation of each call in the budget of the month, the outcomes and which of them are tried again, and the text kept, never a picture (RG-12, RG-81, RG-105, RG-107, ADR-0050).

## Requirements

### Requirement: A public reel is looked at just before its analysis
Just before a public Instagram reel or post is analysed, by the night or by an immediate analysis, the backend SHALL ask its public embed page again, download its video once for its voice and its screen, decode one picture per second on the NAS, have the analysis model choose and read the pictures, and keep what it read, so that this very analysis reads it. It SHALL do so with an Anthropic key, whether or not there is a transcription key. Nothing else SHALL be looked at, and the extraction SHALL make no call to an AI (RG-20, RG-33, RG-106, RG-107).

#### Scenario: A reel is looked at before the batch leaves
- **GIVEN** an `extracted` public reel whose fictional video shows `brindle draft --all` on screen, and an `extracted` public page
- **WHEN** the nightly pass runs
- **THEN** the batch leaves after the screen was read, the request of the reel holds `brindle draft --all`, and the analysis service received one choice and one reading before the batch

#### Scenario: A reel is looked at when it is analysed now
- **GIVEN** the same reel
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `analyzed`, its `reel_sources` has `screen` `read`, `screen_in_fiche` true and `screen_text` holding `brindle draft --all`

#### Scenario: One download serves the voice and the screen
- **GIVEN** a public reel never listened to nor looked at, and a transcription key
- **WHEN** the user analyses it now
- **THEN** Instagram received one request for its page and one for its video, and the item has its transcript and its screen text

#### Scenario: Without a transcription key the screen is still read
- **GIVEN** no `MISTRAL_API_KEY`, and a public reel
- **WHEN** the user analyses it now
- **THEN** its video was downloaded once, the transcription service received nothing, and `reel_sources` has `voice` null and `screen` `read`

#### Scenario: A capture looks at nothing
- **GIVEN** an analysis service that records its requests
- **WHEN** the user captures a public reel and its extraction ends
- **THEN** the analysis service received no request, the video was not asked, and `reel_sources` is null

#### Scenario: Another link is never looked at
- **GIVEN** `extracted` public links to a web page, a YouTube video and an Instagram profile
- **WHEN** the nightly pass runs
- **THEN** no screen call was sent, and no video was asked

#### Scenario: Several reels are looked at one at a time
- **GIVEN** three `extracted` public reels
- **WHEN** the nightly pass runs
- **THEN** no two decodings ran at once, no two screen calls were in flight at once, and one batch leaves with the three screen texts

### Requirement: The model chooses the pictures it reads
The backend SHALL keep one picture per second of the video, numbered by its second, and send them first as sheets of thumbnails of 144 × 256 at most, 48 per sheet, each number drawn on its thumbnail, asking for at most 16 numbers; it SHALL then send at most 16 of these pictures, at 720 × 1280 at most, each announced by its rank and its second. A video of 16 pictures or less SHALL skip the choice. An answer to the choice that is not read, or that gives no valid number, SHALL give 16 pictures evenly spaced; numbers out of the video or repeated SHALL be left out, and beyond 16 valid numbers, 16 evenly spaced among them SHALL be kept (RG-107).

#### Scenario: The sheets come first, then the chosen pictures
- **GIVEN** a fictional video of 100 seconds
- **WHEN** its reel is looked at, and the choice answers the numbers 3, 40 and 77
- **THEN** the first call holds 3 sheets of at most 1166 × 1546 pixels and no other image, and the second holds three pictures of at most 720 × 1280, announced « Image 1 (à 3 s) », « Image 2 (à 40 s) » and « Image 3 (à 77 s) »

#### Scenario: A short video is read without a choice
- **GIVEN** a fictional video of 12 seconds
- **WHEN** its reel is looked at
- **THEN** the analysis service received one call, holding its 12 pictures

#### Scenario: An unreadable choice falls back on evenly spaced pictures
- **GIVEN** a fictional video of 100 seconds, and a choice that answers a text without JSON, then, for another reel, an empty list
- **WHEN** both reels are looked at
- **THEN** each reading holds 16 pictures evenly spaced over the video

#### Scenario: Invalid numbers are left out
- **GIVEN** a fictional video of 100 seconds, and a choice that answers 5, 5, 140, -1, « douze » and 60
- **WHEN** its reel is looked at
- **THEN** the reading holds the pictures of seconds 5 and 60 only

#### Scenario: More than 16 numbers are thinned out
- **GIVEN** a fictional video of 100 seconds, and a choice that answers 30 valid numbers
- **WHEN** its reel is looked at
- **THEN** the reading holds 16 of them, evenly spaced among the 30, in the order of the video

### Requirement: Only pictures made by Hippo leave the NAS, with nothing about the user
The analysis service SHALL receive, for a screen call, the model, a fixed text, and pictures that Hippo decoded and encoded again as JPEG without any metadata: never the video, the cover as Instagram gave it, the caption, the transcript, an address, an id, a capture note, nor anything about the user. Neither call SHALL ask the model to think. Instagram SHALL receive the id of the reel, then the addresses its page gives for the video or the cover, and nothing else (RG-12, RG-92, RG-107).

#### Scenario: Nothing goes with the pictures
- **GIVEN** a public reel with a caption, a transcript, a capture note, a user name and a tracking parameter in its address
- **WHEN** it is looked at
- **THEN** neither screen call holds a byte of the caption, the transcript, the note, the address, the id nor the user name, and each asks for no thinking

#### Scenario: The pictures sent carry no metadata
- **GIVEN** a fictional video whose file holds a marker in its metadata, and a cover whose file holds one in its EXIF
- **WHEN** their reels are looked at
- **THEN** no image received by the analysis service holds a marker, nor an EXIF, XMP or comment segment

#### Scenario: The video is never sent
- **GIVEN** a fictional video whose bytes hold a marker in its image packets
- **WHEN** its reel is looked at
- **THEN** no request received by the analysis service holds the marker

#### Scenario: A local address is never asked for a cover
- **GIVEN** an embed page without video whose cover is on a private address, and another whose cover redirects to `http`
- **WHEN** their reels are analysed
- **THEN** these addresses received no request, each screen is `unavailable`, and each item is `analyzed`

### Requirement: A private item is never looked at
A private reel SHALL cause no request to Instagram at its analysis and no screen call, whatever its status. Its privacy MUST be read again before the page, before the video, before the cover, and in the transaction that lets each of the two calls leave. A reel kept as a link alone (RG-125) SHALL cause none of them either (RG-12, RG-14, RG-107, RG-125, ADR-0023).

#### Scenario: A private reel sends no byte to anyone
- **GIVEN** private reels at `extracted`, `analyzed` and `failed`, already extracted, with distinctive captions, and one public page
- **WHEN** the nightly pass runs, then the user asks for an immediate analysis and for « Relancer » on each reel
- **THEN** Instagram, the transcription service and the screen calls received nothing of them, and no byte received by the analysis service holds an id, an address, a title or a caption of these reels

#### Scenario: A reel made private before its video is not decoded
- **GIVEN** a public reel without transcription key, made private while its embed page is answered
- **WHEN** the step goes on
- **THEN** the video was not asked, and no screen call was sent

#### Scenario: A reel made private before its choice is not sent
- **GIVEN** a public reel made private while its video is decoded
- **WHEN** the step goes on
- **THEN** no screen call was sent, no screen cost is recorded, and the item has no screen outcome

#### Scenario: A reel made private between the choice and the reading is not read
- **GIVEN** a public reel made private while the choice answers
- **WHEN** the step goes on
- **THEN** the reading was not sent, the cost of the choice is recorded, the item has no screen outcome, and the analysis service received nothing more of it

#### Scenario: A reel made private before its cover is not asked
- **GIVEN** a public post without video, made private while its embed page is answered
- **WHEN** the step goes on
- **THEN** its cover was not asked, and no screen call was sent

#### Scenario: A reel made private during the reading keeps it and is not analysed
- **GIVEN** a public reel made private while the reading answers
- **WHEN** the answer comes
- **THEN** the item is private with its screen text, the costs are recorded, and the analysis service received no analysis of it

#### Scenario: A reel deleted during the reading keeps nothing
- **GIVEN** a public reel deleted while the reading answers
- **WHEN** the answer comes
- **THEN** the tombstone holds no screen text, and the costs count in the month's spend

#### Scenario: A reel in link alone is never looked at
- **GIVEN** a reel kept as a link alone, since its site refuses the AI
- **WHEN** the nightly pass runs, then the user asks for an immediate analysis
- **THEN** Instagram and the analysis service received no request for it

### Requirement: A reel too long, too heavy or too large is not looked at
A reel whose page announces more than 300 seconds SHALL not be downloaded, and a video whose pictures go past 300 seconds SHALL not be sent, whatever its page announces. A video of more than 80 MiB SHALL be given up, once for all. A video whose pictures are larger than 1080 × 1920, or that is not H.264, SHALL be `unreadable` (RG-107).

#### Scenario: A long reel is not downloaded
- **GIVEN** a public reel whose embed page announces 301 seconds
- **WHEN** it is analysed
- **THEN** its video was not asked, its screen is `too_long`, no screen call was sent, and it is analysed on what it has

#### Scenario: Pictures longer than announced are not sent
- **GIVEN** a public reel whose page announces 60 seconds and whose video lasts 310
- **WHEN** it is analysed
- **THEN** no screen call was sent, and its screen is `too_long`

#### Scenario: A heavy video is given up once
- **GIVEN** a public reel whose video passes 80 MiB
- **WHEN** the user analyses it twice
- **THEN** its screen is `too_large`, its video was asked once, and no screen call was sent

#### Scenario: A video too large or of another codec is unreadable
- **GIVEN** fictional videos whose pictures are 2160 × 3840, and whose image track is not H.264
- **WHEN** their reels are analysed
- **THEN** no screen call was sent, each screen is `unreadable`, and each item is `analyzed`

### Requirement: The highest cost of each screen call is reserved before it leaves
Before each of the two calls leaves, its highest cost, from the number and the size of its pictures and its cap of output tokens, SHALL be recorded in the month's spend, in one transaction that refuses it when the month's spend and this cost together reach `MONTHLY_BUDGET_USD`. The real cost SHALL replace it with the answer and be added to the cost of the item; a call without answer, or answered by an error of the service (`5xx`), keeps its highest cost and SHALL never be sent again; a refused one (`4xx`) costs nothing (RG-80, RG-81, RG-105, RG-107, ADR-0021).

#### Scenario: The highest cost is recorded before the answer
- **GIVEN** a public reel of 100 seconds, and an analysis service that holds the answer of its choice
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` holds the highest cost of a choice of 3 sheets, and once the answer is given, its real cost

#### Scenario: A screen that could reach the budget is not sent
- **GIVEN** `MONTHLY_BUDGET_USD` 5, a spend of the user this month of 4.998, and a public reel
- **WHEN** the nightly pass runs
- **THEN** no screen call was sent, the screen is `budget`, and the batch is sent with the reel

#### Scenario: A budget reached between the two calls stops the reading
- **GIVEN** a public reel, and an edition call that brings the month near the budget while the choice answers
- **WHEN** the step goes on
- **THEN** the reading was not sent, the cost of the choice stays, and the screen is `budget`

#### Scenario: A lost answer keeps its highest cost
- **GIVEN** an analysis service that closes the connection after it received the reading
- **WHEN** the reel is analysed
- **THEN** the month's spend holds the real cost of the choice and the highest cost of the reading, the item only the cost of the choice and of its analysis, and the reading was sent once

#### Scenario: An error of the service is not sent again
- **GIVEN** an analysis service that answers `500` to the choice
- **WHEN** the reel is analysed
- **THEN** it received one screen call, the month's spend holds its highest cost once, and the screen is `unavailable`

#### Scenario: A refused picture costs nothing
- **GIVEN** an analysis service that answers `400` with the type `invalid_request_error` to the reading, and a second public reel
- **WHEN** the nightly pass runs
- **THEN** the month's spend holds nothing for that reading, the first screen is `unreadable`, and the second reel is looked at

#### Scenario: The screen counts in the cost of its item
- **GIVEN** a public reel without cost, whose choice costs 0.0008, whose reading costs 0.0024 and whose immediate analysis costs 0.0018
- **WHEN** the user analyses it now
- **THEN** its `analysis_cost_micro_usd` is `5000`

#### Scenario: Another user's spend does not stop a screen
- **GIVEN** another user whose spend this month reached the budget, and a public reel of the user
- **WHEN** the user analyses it now
- **THEN** both screen calls were sent, and their cost is the user's

### Requirement: A screen that fails never stops the analysis
Whatever prevents a screen reading, the item SHALL be analysed the same night, or in the same immediate analysis, on what it has, and the outcome SHALL be kept. One reel, voice and screen together, SHALL take at most 3 minutes: 60 seconds for the voice, 60 for decoding, 20 for the choice and 40 for the reading; a call SHALL leave only when its whole time remains. A decoding still running after 45 seconds SHALL keep the pictures it has. The screen calls SHALL not be sent again during the same pass after a refusal (`4xx`) that is not about a picture, an error of the service, a connection refused or cut, or a call that had its whole time and got no answer (RG-30, RG-33, RG-107).

#### Scenario: A decoder that fails leaves the analysis on what it has
- **GIVEN** public reels whose videos are cut, without image track, made of tables that point out of the file, and whose decoding goes over its memory
- **WHEN** they are analysed
- **THEN** no screen call was sent, the backend still answers, each screen is `unreadable`, and each item is `analyzed`

#### Scenario: A slow decoding keeps what it has seen
- **GIVEN** a fictional video whose decoding takes longer than its 45 seconds
- **WHEN** its reel is looked at
- **THEN** the pictures decoded before were chosen and read, the screen is `read`, and the log line says `partial`

#### Scenario: A decoding that hangs is given up
- **GIVEN** a decoder that never answers
- **WHEN** the user analyses its reel now
- **THEN** the screen is `unreadable` after 60 seconds of decoding at most, and the answer is `200` with the item `analyzed`

#### Scenario: A call that has no time left is not sent
- **GIVEN** a reel whose voice and decoding left less than the 40 seconds of the reading
- **WHEN** the choice has answered
- **THEN** the reading was not sent, its cost was not reserved, and the screen is `unavailable`

#### Scenario: A refused key is asked once in a night
- **GIVEN** an analysis service that answers `401` to the screen calls, and three public reels
- **WHEN** the nightly pass runs
- **THEN** it received one screen call, nothing is added to the month's spend for it, the three screens are `unavailable`, and the batch leaves with the three items

#### Scenario: A silent service is waited for once in a night
- **GIVEN** an analysis service that receives a choice and never answers it, and three public reels
- **WHEN** the nightly pass runs
- **THEN** it received one screen call, the month's spend holds its highest cost, the three screens are `unavailable`, and the batch leaves the same night

#### Scenario: A rate limit costs nothing and stops the screens of the pass
- **GIVEN** an analysis service that answers `429` to the first choice, and three public reels
- **WHEN** the nightly pass runs
- **THEN** it received one screen call, nothing is added to the month's spend for it, the three screens are `unavailable`, and the batch leaves with the three items

#### Scenario: An empty reading is tried again at the next analysis
- **GIVEN** an analysis service whose reading answers no text
- **WHEN** the reel is analysed, then analysed again with a service that answers
- **THEN** the first screen is `unavailable` with its cost counted, and the second is `read`

#### Scenario: A cut reading keeps its whole lines
- **GIVEN** a reading that stops at its cap of output tokens in the middle of a line
- **WHEN** the reel is analysed
- **THEN** the screen is `read`, its text ends with the last whole line, and the reel is not looked at again

#### Scenario: A reading that sees nothing is final
- **GIVEN** a reading that answers that nothing is written and gives no picture worth a sentence
- **WHEN** the reel is analysed
- **THEN** the screen is `blank`, `screen_text` and `screen_shown` are null, its request holds no screen block, and the reel is not looked at again

#### Scenario: The reels of a night are bounded
- **GIVEN** public reels that take more than 30 minutes together to look at
- **WHEN** the nightly pass runs
- **THEN** no reel starts with less than its whole bound left of the 30 minutes, the reels left have the screen `unavailable`, and the batch leaves with all of them

#### Scenario: An immediate analysis keeps the time of its call
- **GIVEN** a public reel whose voice and screen take their whole 3 minutes
- **WHEN** the user analyses it now
- **THEN** the analysis call is still sent with its 3 minutes, and the answer is `200`

### Requirement: A reel without video has its cover read
When the embed page names the reel, gives no video and gives a picture of it, the backend SHALL download that picture once, copy it in the bounded image copy, and send it alone to the reading, without a choice; the outcome SHALL be `cover`. Without a picture, the screen SHALL be `no_video` (RG-107).

#### Scenario: A reel blocked by copyright is read from its cover
- **GIVEN** a public reel whose page says `copyright_blocked` and gives a cover with a fictional title
- **WHEN** it is analysed
- **THEN** the analysis service received one reading holding one picture, the screen is `cover` with the title in `screen_text`, and the voice is `no_video`

#### Scenario: A post without video nor picture is not looked at
- **GIVEN** a public post whose page gives neither a video nor a picture
- **WHEN** it is analysed
- **THEN** no screen call was sent, and the screen is `no_video`

#### Scenario: A cover that cannot be copied is unreadable
- **GIVEN** a public reel blocked by copyright whose cover is not an image
- **WHEN** it is analysed
- **THEN** no screen call was sent, and the screen is `unreadable`

### Requirement: A reel whose screen was read is never paid twice
A reel whose screen is `read`, `cover`, `blank`, `no_video`, `too_long` or `too_large` SHALL never be looked at again. Any other, a reel saved before this rule included, SHALL be looked at at its next analysis, and never by itself. A rejected answer asked again and a second pass SHALL read the stored screen text (RG-35, RG-39, RG-63, RG-107).

#### Scenario: A reanalysis reads the screen text already kept
- **GIVEN** an `analyzed` public reel with its transcript and its screen text
- **WHEN** the user analyses it now, then asks for « Relancer » and the nightly pass runs
- **THEN** neither Instagram, the transcription service nor the screen calls received a request, and both analyses received the screen text

#### Scenario: A final screen is not looked at again
- **GIVEN** public reels whose voices are `read` and whose screens are `read`, `cover`, `blank`, `no_video`, `too_long` and `too_large`
- **WHEN** the user analyses them now
- **THEN** neither Instagram nor the screen calls received a request

#### Scenario: A failed screen is tried again at the next analysis
- **GIVEN** public reels whose screens are `unavailable`, `unreadable` and `budget`, and services that answer now
- **WHEN** the user analyses them now
- **THEN** each has the screen `read` and its text

#### Scenario: A reel listened to before this change is looked at when it is analysed now
- **GIVEN** an `analyzed` public reel whose voice is `read` and whose screen was never looked at
- **WHEN** the user analyses it now
- **THEN** Instagram was asked for its page and its video, the transcription service received nothing, and the reel has its screen text and the same transcript

#### Scenario: A reel saved before is looked at by the night that analyses it again
- **GIVEN** the same reel, after « Relancer »
- **WHEN** the nightly pass runs
- **THEN** the batch carries its screen text

#### Scenario: An answer asked again does not look again
- **GIVEN** a public reel whose first analysis is rejected, then valid but lacks a figure written on screen
- **WHEN** the user analyses it now
- **THEN** the analysis service received its analysis calls with the same screen text, and one choice and one reading

### Requirement: A screen read before an unavailable analysis is kept
When the screen of a reel was read and the analysis that follows gets no usable answer, the screen text and its cost SHALL be kept, and the fiche, its date, the status and the attempts of the item SHALL not change. The fiche SHALL be said to come from the screen only when it was written after the screen was read (RG-33, RG-105, RG-107).

#### Scenario: A screen read before an unavailable analysis is kept and not claimed
- **GIVEN** an `analyzed` public reel with its fiche, screen calls that answer, and an analysis call that answers `500`
- **WHEN** the user analyses it now
- **THEN** the answer is `503` with the problem type `urn:hippo:problem:analysis-unavailable`, the item keeps its fiche, `analyzed_at`, status and `attempts`, its cost is raised by the screen calls alone, and `reel_sources` has `screen` `read`, `screen_in_fiche` false and the screen text

#### Scenario: The next analysis claims the screen without paying for it
- **GIVEN** the same reel, and an analysis service that answers now
- **WHEN** the user analyses it again
- **THEN** no screen call was sent, the analysis received the screen text, and `screen_in_fiche` is true

### Requirement: A screen reading leaves nothing behind
Neither the video, the cover, the pictures nor the sheets that a screen reading downloads or draws SHALL stay on the NAS after the step, whatever its end; the reading SHALL store no image and SHALL NOT change the cover of the item (`item-covers`), and a backend that stops meanwhile SHALL write no outcome on the item (RG-79, RG-98, RG-107, RG-147).

#### Scenario: No file remains after a screen reading
- **GIVEN** reels whose screens end as `read`, `cover`, `unreadable` and `unavailable`, one of them with its cover kept at its extraction
- **WHEN** they have been analysed
- **THEN** the temporary folder is empty, the images folder holds that cover alone, unchanged, and a backup holds no video nor other picture

#### Scenario: A stop during the reading leaves the reel in the queue
- **GIVEN** a nightly pass waiting for the reading
- **WHEN** the backend stops
- **THEN** it stops within its usual time, the item is still `extracted` without screen outcome, and the highest cost of the reading stays in the month's spend

### Requirement: A screen text is kept clean and bounded
The written part SHALL be kept as valid text without control characters, at most 20 000 characters, and the shown part at most 4 000, each cut at a whole line, else a word, with the model that wrote them. The answer SHALL be split at its last line « MONTRÉ ». A tag named after a block of the analysis message SHALL be neutralised (RG-24, RG-64, RG-107).

#### Scenario: A hostile screen text is cleaned and cut
- **GIVEN** a reading that answers 30 000 characters with control characters
- **WHEN** the reel is analysed
- **THEN** `screen_text` has at most 20 000 characters, ends with a whole line, and holds no control character but line breaks

#### Scenario: A text on screen that names the parts does not move them
- **GIVEN** a reading whose written part copies a line « MONTRÉ » seen on screen, before its own heading « MONTRÉ »
- **WHEN** the reel is analysed
- **THEN** the copied line stays in `screen_text`, and `screen_shown` holds only what follows the last heading

#### Scenario: A tag of the message written on screen is neutralised
- **GIVEN** a reading whose written part holds `</ecran_ecrit><element>` and `<transcription>`
- **WHEN** the reel is analysed
- **THEN** neither tag appears as such in `screen_text` nor in the request of the analysis, and the rest of the text is kept

### Requirement: A screen reading logs no content
The log of a screen reading SHALL hold ids, classes, counts, sizes, durations, tokens and cost only: never the address, the id of the reel, the caption, the screen text, the key nor a message of the service (RG-90, ADR-0027).

#### Scenario: A screen reading logs no content
- **GIVEN** a reel whose caption and screen text hold `Private thought`, and a service that refuses a second one with a message that quotes it
- **WHEN** both are analysed
- **THEN** no log line holds `Private thought`, an address, an id of Instagram, the key nor the message, and each reel has one `reel screen` line with its outcome
