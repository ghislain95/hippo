package main

import (
	"fmt"
	"io/fs"
	"os"
	"strings"
)

// screenCopy is the generated copy of what the analysis model receives to read the screen of a
// reel (docs/prompt/screen, reel-images design D4, D10): the system text of both calls, the
// instruction of the choice and the one of the reading, and their one version. Its keys keep this
// order.
type screenCopy struct {
	PromptVersion int    `json:"prompt_version"`
	System        string `json:"system"`
	Choose        string `json:"choose"`
	Read          string `json:"read"`
}

// screenHeadings are the lines of the reading that the code splits its answer at.
var screenHeadings = []string{"ÉCRIT À L'ÉCRAN", "MONTRÉ"}

// ScreenCopy returns the generated copy of the prompts of dir (docs/prompt/screen), which the
// backend embeds as it does the one of the captures. The three files share one version.
func ScreenCopy(dir string) ([]byte, error) {
	files := os.DirFS(dir)
	var copied screenCopy
	for _, part := range []struct {
		file string
		dest *string
	}{{"README.md", &copied.System}, {"choose-prompt.md", &copied.Choose}, {"read-prompt.md", &copied.Read}} {
		source, err := fs.ReadFile(files, part.file)
		if err != nil {
			return nil, fmt.Errorf("read the reading prompts: %w", err)
		}
		prompt, err := readPrompt(source)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", part.file, err)
		}
		if copied.PromptVersion == 0 {
			copied.PromptVersion = prompt.PromptVersion
		} else if prompt.PromptVersion != copied.PromptVersion {
			return nil, fmt.Errorf("%s: version %d, want %d, the one of README.md", part.file, prompt.PromptVersion, copied.PromptVersion)
		}
		*part.dest = prompt.Fixed
	}
	for _, heading := range screenHeadings {
		if !strings.Contains("\n"+copied.Read+"\n", "\n"+heading+"\n") {
			return nil, fmt.Errorf("read-prompt.md: no line %q, which the answer is split at", heading)
		}
	}
	raw, err := encodeGenerated(copied)
	if err != nil {
		return nil, fmt.Errorf("encode the reading prompts: %w", err)
	}
	return raw, nil
}
