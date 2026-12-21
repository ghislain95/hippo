# reel-transcription Specification

## Purpose
Describes how the voice of a public Instagram reel is listened to, just before its analysis: which items are listened to and never a private one, what leaves the NAS and to whom, the bounds of time, size and cost, the reservation of the cost in the budget of the month, the outcomes and which of them are tried again, the transcript kept, and what a failure leaves (RG-106).

## Requirements

### Requirement: A public reel is listened to just before its analysis
Just before a public Instagram reel or post is analysed, by the night or by an immediate analysis, the backend SHALL ask its public embed page again, download its video, have its sound transcribed, and keep the transcript, so that this very analysis reads it. Nothing else SHALL be listened to, and the extraction SHALL make no call to an AI (RG-20, RG-33, RG-106).

#### Scenario: A reel is listened to before the batch leaves
- **GIVEN** an `extracted` public reel whose video says « Mélange le sarrasin et laisse reposer 25 minutes », and an `extracted` public page
- **WHEN** the nightly pass runs
- **THEN** the batch leaves after the transcription, the request of the reel holds the sentence, and the transcription service received one request

#### Scenario: A reel is listened to when it is analysed now
- **GIVEN** the same reel
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `analyzed`, its `reel_sources` holding the sentence as `transcript`, and the analysis received the sentence

#### Scenario: A capture listens to nothing
- **GIVEN** a transcription service that records its requests
- **WHEN** the user captures a public reel and its extraction ends
- **THEN** the service received no request, the video was not asked, and `reel_sources` is null

#### Scenario: Another link is never listened to
- **GIVEN** `extracted` public links to a web page, a YouTube video and an Instagram profile
- **WHEN** the nightly pass runs
- **THEN** the transcription service received no request, and the sites received none

#### Scenario: Several reels are listened to one at a time
- **GIVEN** three `extracted` public reels
- **WHEN** the nightly pass runs
- **THEN** the transcription service never held two requests at once, and one batch leaves with the three transcripts

### Requirement: Only the sound of a reel leaves the NAS
The transcription service SHALL receive the name of the model and one file: the bytes that the video gives as packets of its first sound track, under a description written anew, and nothing else. A video whose sound packets share a byte with a packet of another track, or with each other, SHALL be refused. With the sound SHALL go no image, no caption, no address, no id, no capture note, nothing about the user. Instagram SHALL receive the id of the reel and nothing else (RG-92, RG-106).

#### Scenario: The images never leave
- **GIVEN** a fictional video whose image packets all hold a marker, and whose sound packets hold another one
- **WHEN** its reel is listened to
- **THEN** the request received by the transcription service holds the sound packets in their order, and the marker of the images nowhere

#### Scenario: A sound that points at the images is refused
- **GIVEN** a video whose sound table gives the place of an image packet, and one whose sound packets overlap each other
- **WHEN** their reels are analysed
- **THEN** the transcription service received nothing, each voice is `unreadable`, and each item is `analyzed`

#### Scenario: Nothing is copied of the description of the sound
- **GIVEN** a video whose description of the sound holds a marker after its configuration
- **WHEN** its reel is listened to
- **THEN** the sound is received with its rate and its channels, and the marker nowhere

#### Scenario: Of several sound tracks, the first is heard
- **GIVEN** a video with two sound tracks, each with its marker
- **WHEN** its reel is listened to
- **THEN** the request holds the marker of the first track only, and the log line gives `sound_tracks` 2

#### Scenario: Nothing goes with the sound
- **GIVEN** a public reel with a caption, a capture note, a user name and a tracking parameter in its address
- **WHEN** it is listened to
- **THEN** the request holds the model and one file named `audio.m4a`, and no byte of the caption, the note, the address, the id nor the user name

#### Scenario: Instagram is asked by the id alone
- **GIVEN** the same reel
- **WHEN** it is listened to
- **THEN** the embed page was asked without query nor user name, and the video without cookie nor referrer

#### Scenario: A local address is never asked for a video
- **GIVEN** an embed page that gives a video on a private address, and another one whose video redirects to a private address
- **WHEN** their reels are analysed
- **THEN** these addresses received no connection, the voices are `unavailable`, and the items are analysed on their captions

#### Scenario: A video redirected to http is not downloaded
- **GIVEN** an embed page whose video redirects to an `http` address
- **WHEN** its reel is analysed
- **THEN** that address received no request, and the voice is `unavailable`

### Requirement: A private item is never listened to
A private reel SHALL cause no request to Instagram at its analysis, none to the transcription service, and no byte of it to the analysis service, whatever its status. Its privacy MUST be read again before the page, before the video, and in the transaction that lets its sound leave. A reel kept as a link alone (RG-125) SHALL cause none of them either (RG-12, RG-14, RG-106, RG-125, ADR-0023).

#### Scenario: A private reel sends no byte to anyone
- **GIVEN** private reels at `extracted`, `analyzed` and `failed`, already extracted, with distinctive captions, and one public page
- **WHEN** the nightly pass runs, then the user asks for an immediate analysis and for « Relancer » on each reel
- **THEN** Instagram and the transcription service received no request, and no byte received by the analysis service holds an id, an address, a title or a caption of these reels

#### Scenario: A reel made private before its page is not asked
- **GIVEN** a public reel selected by the nightly pass, then made private before it is listened to
- **WHEN** the pass goes on
- **THEN** neither Instagram nor the transcription service received a request, and the batch does not carry it

#### Scenario: A reel made private before its video is not downloaded
- **GIVEN** a public reel made private while its embed page is answered
- **WHEN** the listening goes on
- **THEN** the video was not asked, and the transcription service received nothing

#### Scenario: A reel made private before its sound leaves is not sent
- **GIVEN** a public reel made private while its video is downloaded
- **WHEN** the listening goes on
- **THEN** the transcription service received nothing, no cost is recorded, and the item has no voice outcome

#### Scenario: A reel made private during the transcription keeps it and is not analysed
- **GIVEN** a public reel made private while the transcription service answers
- **WHEN** the answer comes
- **THEN** the item is private with its transcript, its cost is recorded, and the analysis service received nothing of it

#### Scenario: A reel deleted during the transcription keeps nothing
- **GIVEN** a public reel deleted while the transcription service answers
- **WHEN** the answer comes
- **THEN** the tombstone holds no transcript, and the cost counts in the month's spend

#### Scenario: A reel in link alone is never listened to
- **GIVEN** a reel kept as a link alone, since its site refuses the AI
- **WHEN** the nightly pass runs, then the user asks for an immediate analysis
- **THEN** Instagram, the transcription service and the analysis service received no request

### Requirement: A reel too long or too heavy is not listened to
A reel whose page announces more than 300 seconds SHALL not be downloaded, and a sound that lasts more than 300 seconds, counted from its packets and the rate of its own configuration, SHALL not be sent, whatever its file or its page announces. A video of more than 80 MiB SHALL be given up, once for all (RG-106).

#### Scenario: A long reel is not downloaded
- **GIVEN** a public reel whose embed page announces 301 seconds
- **WHEN** it is analysed
- **THEN** its video was not asked, its voice is `too_long`, and it is analysed on its caption

#### Scenario: A sound longer than announced is not sent
- **GIVEN** a public reel whose page announces 60 seconds and whose sound lasts 400
- **WHEN** it is analysed
- **THEN** the transcription service received nothing, and its voice is `too_long`

#### Scenario: A sound that lies about its length is not sent
- **GIVEN** a video whose tables announce 60 seconds for the packets of 400, and one whose timescale is zero
- **WHEN** their reels are analysed
- **THEN** the transcription service received nothing, and the voices are `too_long` and `unreadable`

#### Scenario: A heavy video is given up once
- **GIVEN** public reels whose videos announce 81 MiB, and pass 80 MiB without announcing it
- **WHEN** the user analyses each of them twice
- **THEN** each voice is `too_large`, each video was asked once at most, and the transcription service received nothing

### Requirement: The highest cost of a transcription is reserved before the sound leaves
Before a sound leaves, its highest cost SHALL be recorded in the month's spend, in one transaction that refuses it when the month's spend and this cost together reach `MONTHLY_BUDGET_USD`. The real cost SHALL replace it with the answer; a sending without answer, or answered by an error of the service (`5xx`), keeps the highest and SHALL never be sent again; a refused one (`4xx`) costs nothing (RG-80, RG-81, RG-106, ADR-0021).

#### Scenario: The highest cost is recorded before the answer
- **GIVEN** a public reel whose sound lasts 61 seconds, and a transcription service that holds its answer
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` holds the cost of two minutes, and once the answer is given, the cost of the seconds heard

#### Scenario: A voice that could reach the budget is not sent
- **GIVEN** `MONTHLY_BUDGET_USD` 5, a spend of the user this month of 4.99, and a public reel whose sound lasts 180 seconds
- **WHEN** the nightly pass runs
- **THEN** the transcription service received nothing, the voice is `budget`, and the batch is sent with the reel on its caption

#### Scenario: A lost answer keeps its highest cost
- **GIVEN** a transcription service that closes the connection after it received the sound
- **WHEN** the reel is analysed
- **THEN** the month's spend holds the highest cost, the item has only the cost of its analysis, and the sound was sent once

#### Scenario: An error of the service is not sent again
- **GIVEN** a transcription service that answers `500`
- **WHEN** the reel is analysed
- **THEN** it received one request, the month's spend holds the highest cost once, and the voice is `unavailable`

#### Scenario: A sound the service cannot decode costs nothing
- **GIVEN** a transcription service that answers `400` with the code of a file it cannot decode, and a second public reel
- **WHEN** the nightly pass runs
- **THEN** the month's spend holds nothing for the first one, its voice is `unreadable`, and the second one is listened to

#### Scenario: The voice counts in the cost of its item
- **GIVEN** a public reel without cost, whose transcription costs 0.00385 and whose immediate analysis costs 0.0018
- **WHEN** the user analyses it now
- **THEN** its `analysis_cost_micro_usd` is `5650`

#### Scenario: Another user's spend does not stop a voice
- **GIVEN** another user whose spend this month reached the budget, and a public reel of the user
- **WHEN** the user analyses it now
- **THEN** the transcription service received its sound, and the cost is the user's

### Requirement: A voice that fails never stops the analysis
Whatever prevents a listening, the item SHALL be analysed the same night, or in the same immediate analysis, on what it has, and the outcome SHALL be kept. The voice of one reel SHALL take at most 60 seconds of the bound of its reel, and the reels of a night, voice and screen, 30 minutes together; a sound SHALL leave only when the whole time of its call remains. The transcription service SHALL not be asked again during the same pass after a refusal (`4xx`) that is not about the file, an error of the service, a connection refused or cut, or a call that had its whole time and got no answer; a sound that does not leave because the whole time of its call no longer remains SHALL never count as such. Instagram SHALL not be asked again during the same pass after a `429` or a redirect to its login (RG-30, RG-33, RG-106, RG-107).

#### Scenario: Without a key nothing changes
- **GIVEN** no `MISTRAL_API_KEY`, and a public reel
- **WHEN** the backend starts and the nightly pass runs
- **THEN** a log line says that the voice is not listened to, the transcription service received no request, the request of the reel holds no transcription block, and `reel_sources` has `voice` null

#### Scenario: A reel without video is analysed on its caption
- **GIVEN** public posts whose embed pages give a caption and say, one that it is no video, the other that it is blocked by copyright
- **WHEN** they are analysed
- **THEN** each voice is `no_video`, and each item is `analyzed`

#### Scenario: A video that is not given is tried again
- **GIVEN** a public reel whose embed page gives its caption, no video and no reason, then its video the next day
- **WHEN** the user analyses it on both days
- **THEN** its voice is `unavailable`, then `read`

#### Scenario: A reel whose caption was not read is analysed on its voice
- **GIVEN** a public reel in fallback, without content, whose video says how to remove a label in three steps
- **WHEN** it is analysed
- **THEN** its request holds the transcript and no content, and `reel_sources` has `caption` false and `voice` `read`

#### Scenario: A reel without voice is analysed on its caption
- **GIVEN** a transcription service that answers an empty text
- **WHEN** the reel is analysed
- **THEN** its voice is `no_speech`, its transcript is null, and its request has no block of transcription

#### Scenario: A video that cannot be read is analysed on its caption
- **GIVEN** public reels whose videos are fragmented, cut, without sound table, and made of tables that point out of the file
- **WHEN** they are analysed
- **THEN** the transcription service received nothing, the backend still answers, each voice is `unreadable`, and each item is `analyzed`

#### Scenario: A refused key is asked once in a night
- **GIVEN** a transcription service that answers `401`, and three public reels
- **WHEN** the nightly pass runs
- **THEN** it received one sound, nothing is added to the month's spend, the three voices are `unavailable`, and the batch leaves with the three items

#### Scenario: Any other refusal stops the listening of the night
- **GIVEN** public reels, and a transcription service that answers in turn, night after night, `400` about the model, `404`, `408`, `410`, `413`, `415` and `422`
- **WHEN** each nightly pass runs
- **THEN** it received one sound per night, each voice is `unavailable`, and nothing is added to the month's spend

#### Scenario: A silent service is waited for once in a night
- **GIVEN** a transcription service that receives a sound and never answers, and three public reels
- **WHEN** the nightly pass runs
- **THEN** it received one sound, the month's spend holds one highest cost, the three voices are `unavailable`, and the batch leaves the same night with the three items

#### Scenario: A sound that has no time left is not sent
- **GIVEN** a listening whose page, video and sound left less than the time of a call
- **WHEN** the sound is ready
- **THEN** the transcription service received nothing, no cost is recorded, the voice is `unavailable`, and the next reel is listened to

#### Scenario: Instagram that asks for a login is left alone for the night
- **GIVEN** three public reels, and an Instagram that answers `429` for the first, or redirects it to its login
- **WHEN** the nightly pass runs
- **THEN** Instagram received one request, the three voices are `unavailable`, and the batch leaves with the three items

#### Scenario: A service that is down is asked once in a night
- **GIVEN** a transcription service that refuses the connections, and three public reels
- **WHEN** the nightly pass runs
- **THEN** one connection was tried, the three voices are `unavailable`, and the batch leaves the same night with the three items

#### Scenario: An overloaded service is asked once more
- **GIVEN** a transcription service that answers `429`, then a text
- **WHEN** the reel is analysed
- **THEN** it received two requests, and the voice is `read`

#### Scenario: A slow voice is given up
- **GIVEN** a video that never ends to download
- **WHEN** the user analyses its reel now
- **THEN** the voice is `unavailable` after 60 seconds at most, and the answer is `200` with the item `analyzed` on its caption

#### Scenario: The voices of a night are bounded
- **GIVEN** public reels that take more than 30 minutes together to listen to
- **WHEN** the nightly pass runs
- **THEN** no reel starts with less than its whole bound left of the 30 minutes, the reels left have the voice `unavailable`, and the batch leaves with all of them

### Requirement: A reel that has its transcript is never paid twice
A reel whose voice is `read`, `no_speech`, `no_video`, `too_long` or `too_large` SHALL never be listened to again: Instagram SHALL be asked again only for a screen still to be read. Any other, a reel saved before this rule included, SHALL be listened to at its next analysis, and never by itself (RG-35, RG-39, RG-63, RG-106, RG-107).

#### Scenario: A reanalysis reads the transcript already kept
- **GIVEN** an `analyzed` public reel with its transcript and its screen `read`
- **WHEN** the user analyses it now, then asks for « Relancer » and the nightly pass runs
- **THEN** neither Instagram nor the transcription service received a request, and both analyses received the transcript

#### Scenario: A reel without voice is not listened to again
- **GIVEN** public reels whose voices are `no_speech`, `no_video`, `too_long` and `too_large`, and whose screens are final
- **WHEN** the user analyses them now
- **THEN** neither Instagram nor the transcription service received a request

#### Scenario: A failed listening is tried again at the next analysis
- **GIVEN** public reels whose voices are `unavailable`, `unreadable` and `budget`, and services that answer now
- **WHEN** the user analyses them now
- **THEN** each has the voice `read` and its transcript

#### Scenario: A reel saved before is listened to when it is analysed now
- **GIVEN** a database of before the update with an `analyzed` public reel
- **WHEN** the backend starts with the update, then the user analyses the reel now
- **THEN** nothing was asked before the analysis, then the reel has its transcript and its caption is unchanged

#### Scenario: A reel saved before is listened to by the night that analyses it again
- **GIVEN** the same reel, after « Relancer »
- **WHEN** the nightly pass runs
- **THEN** the batch carries its transcript

#### Scenario: An answer asked again does not listen again
- **GIVEN** a public reel whose first analysis is rejected, then valid but lacks a figure
- **WHEN** the user analyses it now
- **THEN** the analysis service received its calls with the same transcript, and the transcription service one request

### Requirement: A voice read before an unavailable analysis is kept
When the voice of a reel was read and the analysis that follows gets no usable answer, the transcript and its cost SHALL be kept, and the fiche, its date, the status and the attempts of the item SHALL not change. The fiche SHALL be said to come from the voice only when it was written after the voice was read (RG-33, RG-105, RG-106).

#### Scenario: A voice read before an unavailable analysis is kept and not claimed
- **GIVEN** an `analyzed` public reel with its fiche, a transcription service that answers, and an analysis service that answers `500`
- **WHEN** the user analyses it now
- **THEN** the answer is `503` with the problem type `urn:hippo:problem:analysis-unavailable`, the item keeps its fiche, `analyzed_at`, status and `attempts`, its cost is raised by the transcription alone, and `reel_sources` has `voice` `read`, `in_fiche` false and the transcript

#### Scenario: The next analysis claims the voice without paying for it
- **GIVEN** the same reel, and an analysis service that answers now
- **WHEN** the user analyses it again
- **THEN** the transcription service received no new request, the analysis received the transcript, and `in_fiche` is true

### Requirement: A listening leaves nothing behind
Neither a video nor a sound SHALL stay on the NAS after the listening, whatever its end, and a backend that stops meanwhile SHALL write no outcome on the item (RG-98, RG-106).

#### Scenario: No file remains after a listening
- **GIVEN** reels whose voices end as `read`, `unreadable` and `unavailable`
- **WHEN** they have been analysed
- **THEN** the temporary folder is empty, and a backup holds no video nor sound

#### Scenario: A stop during the transcription leaves the reel in the queue
- **GIVEN** a nightly pass waiting for the transcription service
- **WHEN** the backend stops
- **THEN** it stops within its usual time, the item is still `extracted` without voice outcome, and the highest cost stays in the month's spend

### Requirement: A transcript is kept clean and bounded
A transcript SHALL be kept as valid text without control characters, at most 20 000 characters, cut at a word, with the model that wrote it (RG-24, RG-64, RG-106).

#### Scenario: A hostile transcript is cleaned and cut
- **GIVEN** a transcription service that answers 30 000 characters with control characters
- **WHEN** the reel is analysed
- **THEN** its transcript has at most 20 000 characters, ends with a whole word, and holds no control character but line breaks

### Requirement: A listening logs no content
The log of a listening SHALL hold ids, classes, sizes, durations and cost only: never the address, the id of the reel, the caption, the transcript, the key nor a message of the service (RG-90, ADR-0027).

#### Scenario: Listening logs no content
- **GIVEN** a reel whose caption and voice hold `Private thought`, and a service that refuses a second one with a message that quotes it
- **WHEN** both are analysed
- **THEN** no log line holds `Private thought`, an address, an id of Instagram, the key nor the message, and each reel has one line with its outcome
