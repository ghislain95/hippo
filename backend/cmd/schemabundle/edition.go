package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"

	"github.com/santhosh-tekuri/jsonschema/v6"
)

// maxEditionFixed is the size in bytes a fixed part of the editions stays under: it is paid twice
// a day (news-writing design D12).
const maxEditionFixed = 8000

// editionTools are the files of the tools the editions offer to the AI, by the name of the tool,
// which is the title of its schema.
var editionTools = map[string]string{
	"sort_general": "sort-general.schema.json",
	"sort_tech":    "sort-tech.schema.json",
	"write_events": "write-events.schema.json",
}

// editionCopy is the generated copy of what the AI receives to make a morning edition: the two
// prompts and the schema of each tool, as written.
type editionCopy struct {
	Sort  promptCopy                 `json:"sort"`
	Write promptCopy                 `json:"write"`
	Tools map[string]json.RawMessage `json:"tools"` // encoded in the order of their names
}

// EditionCopy returns the generated copy of the prompts and tool schemas of dir
// (docs/prompt/edition), which the backend embeds as it does the one of the captures.
func EditionCopy(dir string) ([]byte, error) {
	files, copied := os.DirFS(dir), editionCopy{Tools: map[string]json.RawMessage{}}
	for file, dest := range map[string]*promptCopy{"sort-prompt.md": &copied.Sort, "write-prompt.md": &copied.Write} {
		source, err := fs.ReadFile(files, file)
		if err != nil {
			return nil, fmt.Errorf("read the prompts of the editions: %w", err)
		}
		if *dest, err = readPrompt(source); err != nil {
			return nil, fmt.Errorf("%s: %w", file, err)
		}
		if size := len(dest.Fixed); size >= maxEditionFixed {
			return nil, fmt.Errorf("%s: a fixed part of %d bytes, want under %d", file, size, maxEditionFixed)
		}
	}
	for tool, file := range editionTools {
		source, err := fs.ReadFile(files, file)
		if err != nil {
			return nil, fmt.Errorf("read the schemas of the editions: %w", err)
		}
		if err := checkTool(source, tool); err != nil {
			return nil, fmt.Errorf("%s: %w", file, err)
		}
		copied.Tools[tool] = source
	}
	raw, err := encodeGenerated(copied)
	if err != nil {
		return nil, fmt.Errorf("encode the prompts of the editions: %w", err)
	}
	return raw, nil
}

// checkTool checks that source is a JSON Schema that says which tool it is, name, and describes it.
func checkTool(source []byte, name string) error {
	doc, err := jsonschema.UnmarshalJSON(bytes.NewReader(source))
	if err != nil {
		return fmt.Errorf("parse the schema: %w", err)
	}
	compiler := jsonschema.NewCompiler()
	compiler.DefaultDraft(jsonschema.Draft2020)
	if err := compiler.AddResource("tool.json", doc); err != nil {
		return fmt.Errorf("load the schema: %w", err)
	}
	if _, err := compiler.Compile("tool.json"); err != nil {
		return fmt.Errorf("compile the schema: %w", err)
	}
	var root struct {
		Title       string `json:"title"`
		Description string `json:"description"`
	}
	if err := json.Unmarshal(source, &root); err != nil {
		return fmt.Errorf("parse the schema: %w", err)
	}
	if root.Title != name || root.Description == "" {
		return fmt.Errorf("a schema titled %q, want %q with a description", root.Title, name)
	}
	return nil
}
