# Delta for reel-transcription

## MODIFIED Requirements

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
