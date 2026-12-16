package news

import (
	"time"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// onceADayAfter is how long a source fails before it is asked once a day only (RG-111).
	onceADayAfter = 24 * time.Hour
	// onceADay is the least time between two requests to such a source, a little under a day: a
	// request leaves a few seconds after its reading time, and the one of the next day must not
	// slip to the reading time after.
	onceADay = 22*time.Hour + 30*time.Minute
)

// readingTimes returns the reading times of the date of loc days after the one of now: its 12
// odd hours, in order, clock changes included (RG-111, design D4).
func readingTimes(now time.Time, days int, loc *time.Location) []time.Time {
	year, month, day := now.In(loc).Date()
	// time.Date normalises the day; noon is never inside a clock change.
	year, month, day = time.Date(year, month, day+days, 12, 0, 0, 0, loc).Date()
	times := make([]time.Time, 0, 12)
	for hour := 1; hour < 24; hour += 2 {
		times = append(times, schedule.Daily{Hour: hour}.RunAt(year, month, day, loc))
	}
	return times
}

// lastReadingTime is the latest reading time at or before now.
func lastReadingTime(now time.Time, loc *time.Location) time.Time {
	var last time.Time
	for _, at := range append(readingTimes(now, -1, loc), readingTimes(now, 0, loc)...) {
		if !at.After(now) {
			last = at
		}
	}
	return last
}

// nextReadingTime is the first reading time after now.
func nextReadingTime(now time.Time, loc *time.Location) time.Time {
	times := append(readingTimes(now, 0, loc), readingTimes(now, 1, loc)...)
	for _, at := range times {
		if at.After(now) {
			return at
		}
	}
	return times[len(times)-1] // unreachable: the next day has reading times
}

// due tells whether the source f is to be asked at now, last being the latest reading time. It
// follows from the last attempt alone, so that a restart asks nothing twice and a missed
// reading time is caught up once. The ages of a failing source are measured at the reading
// time, not at now: it is then asked at the same reading time each day, never between two.
func due(f store.Feed, now, last time.Time) bool {
	switch {
	case f.LastAttemptAt == nil || f.LastAttemptAt.After(now): // never, or by a clock that was wrong
		return true
	case f.FailingSince != nil && last.Sub(*f.FailingSince) > onceADayAfter:
		return last.Sub(*f.LastAttemptAt) > onceADay
	default:
		return f.LastAttemptAt.Before(last)
	}
}
