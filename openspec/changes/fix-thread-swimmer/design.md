# Design

## D1 — One limit, in `useFollowed`

`living-today` D8 took 0.72 point a millisecond because the mascot goes sideways six times as fast as the page in the middle of a room, where it would jump more than its length (48 points) between two images. On a page 402 points wide:

| Page, points a second | Jump at 120 images a second | At 60 |
| --- | --- | --- |
| 740, an ordinary swipe | 36 | 72 |
| 1,300, a quick one | 63 | 123 |
| 1,500, the limit | 73 | 141 |

The reason holds, its price was not seen: a finger that scrolls takes the page at 740 to 1,300 points a second, so the mascot was almost never there. A jump longer than its length, for the few images of the middle of a room, is taken rather than no mascot: the crossing starts and ends straight down, so at both ends of the room the mascot hardly goes sideways, and the eye finds it again. Over 1,500 the page is thrown, a room has six images at most, and the mascot leaves as before.

The number goes into `useFollowed`, which both callers read: `useAlongLine` (« Plonger ») is unchanged.

Rejected: no limit at all (thrown at 3,000 points a second, it would be seen in one image or two, on one side then on the other); a mascot that comes behind the tip at its own pace (it would go on once the finger has stopped, against « it stops when the finger does »).
