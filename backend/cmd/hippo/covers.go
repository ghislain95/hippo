package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"sync"
	"time"

	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/schedule"
)

// coverNight is when the extraction makes the covers of the images and of the links already there, in Paris
// time (RG-147, item-covers design D7, image-covers design D5): the NAS is kept awake from 2:00 to 4:30 only
// (docs/runbook-nas.md). It starts beside the nightly analysis (2:00) and lasts about 27 minutes at worst,
// 10 for the images and 17 for the links, over before the backup (3:00) and the updates of the NAS (4:00).
// That does not count what the images wait for their turn (turn.go), up to a minute each while the analysis
// takes the pictures of reels: a night that ends later loses nothing, since the backup copies the database
// before the files. The night of the spring change has no 2:15: it then starts at 3:00, with the analysis
// and the backup.
var coverNight = schedule.Daily{Hour: 2, Minute: 15}

// coverOptions is what the extraction needs to keep the covers (RG-147), small copies made by children of
// this binary (`hippo copy-image`): the one of a link once the child that reads its page is over, within the
// memory of that child; the one of a captured image in the turn of the large children (turn.go).
func coverOptions(assets *assetfs.Dir, executable string, turn heavyTurn) *extraction.CoverOptions {
	child := []string{executable, imagecopy.ChildCommand}
	return &extraction.CoverOptions{
		Files:    coverFiles{assets},
		Copier:   imagecopy.NewCopier(child, extraction.CoverLimits()),
		Captured: turn.copier(imagecopy.NewCopier(child, extraction.CapturedLimits())),
	}
}

// coverFiles keeps the files of the covers in the assets directory, as those of the captured images: the
// domains do not know it (extraction.CoverFiles).
type coverFiles struct{ assets *assetfs.Dir }

// Open opens the captured image at path.
func (f coverFiles) Open(path string) (*os.File, error) { return f.assets.Open(path) }

// Keep writes r to <userID>/<id>.jpg, synced before it returns: no row ever points to a missing file
// (ADR-0004). Nothing is left when it fails; a crash meanwhile leaves a file that the next start removes.
func (f coverFiles) Keep(ctx context.Context, userID, id string, r io.Reader) (path string, err error) {
	file, err := f.assets.CreateTemp()
	if err != nil {
		return "", err
	}
	path = userID + "/" + id + ".jpg"
	if _, err = io.Copy(file, r); err != nil {
		err = fmt.Errorf("copy cover: %w", err)
	} else if err = ctx.Err(); err == nil {
		err = file.Commit(path)
	}
	if err != nil {
		return "", errors.Join(err, file.Remove())
	}
	file.Keep()
	return path, nil
}

// Remove removes the file of a cover that no row references.
func (f coverFiles) Remove(path string) error { return f.assets.Remove(path) }

// startCovers calls night every day at coverNight, until stop is called or ctx is done. A night missed
// while the NAS was off is not caught up. night only wakes the extraction, which does the work.
func startCovers(ctx context.Context, paris *time.Location, clock schedule.Clock, logger *slog.Logger, night func()) (stop func()) {
	ctx, cancel := context.WithCancel(ctx)
	var wg sync.WaitGroup
	wg.Go(func() {
		schedule.Run(ctx, coverNight, paris, clock, logger.With(slog.String("schedule", "covers")), func(context.Context) { night() })
	})
	return func() {
		cancel()
		wg.Wait()
	}
}
