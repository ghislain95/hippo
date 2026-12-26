// Command schemabundle assembles the classify_item tool schema and its fiche schemas into one
// self-contained JSON Schema (no external $ref), validates the fiche examples against it
// (docs/prompt/README.md, ADR-0006, ADR-0031), and emits the fiche schemas as OpenAPI
// components for the API contract (ADR-0035). It also copies the fixed part and the version of
// the system prompt (docs/prompt/system-prompt.md) into a JSON file the backend embeds, since an
// embed directive cannot reach docs/ (design.md D4 of submit-nightly-batch), and, into another, the
// prompts and tool schemas of the morning editions (docs/prompt/edition, news-writing design D12), into
// a third the prompts of the screen of a reel (docs/prompt/screen, reel-images design D10), into a
// fourth the prompt and tool of the comparison of two fiches (docs/prompt/related, related-items D13),
// into a fifth the prompt of the web search (docs/prompt/web, web-supplement design D15), and into two others
// those of the search and of the comparison that a capture note asks for (docs/prompt/asked and
// docs/prompt/compare, capture-note design D19, D20).
//
// Usage:
//
//	schemabundle -schemas <dir> -examples <dir> -out <file> -openapi-out <file> -prompt <file> -prompt-out <file> -edition <dir> -edition-out <file> -screen <dir> -screen-out <file> -related <dir> -related-out <file> -web <dir> -web-out <file> -asked <dir> -asked-out <file> -compare <dir> -compare-out <file>          write them all
//	schemabundle -schemas <dir> -examples <dir> -out <file> -openapi-out <file> -prompt <file> -prompt-out <file> -edition <dir> -edition-out <file> -screen <dir> -screen-out <file> -related <dir> -related-out <file> -web <dir> -web-out <file> -asked <dir> -asked-out <file> -compare <dir> -compare-out <file> -check   fail if stale
package main

import (
	"bytes"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"slices"
)

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "schemabundle:", err)
		os.Exit(1)
	}
}

func run(args []string, stdout io.Writer) error {
	flags := flag.NewFlagSet("schemabundle", flag.ContinueOnError)
	schemasDir := flags.String("schemas", "", "directory of classify-item.schema.json")
	examplesDir := flags.String("examples", "", "directory of the example classify_item answers")
	out := flags.String("out", "", "bundled schema file")
	openAPIOut := flags.String("openapi-out", "", "OpenAPI components file of the fiches")
	promptSource := flags.String("prompt", "", "system prompt (docs/prompt/system-prompt.md)")
	promptOut := flags.String("prompt-out", "", "generated copy of the fixed part and version of the prompt")
	editionSource := flags.String("edition", "", "directory of the prompts and schemas of the editions (docs/prompt/edition)")
	editionOut := flags.String("edition-out", "", "generated copy of the prompts and schemas of the editions")
	screenSource := flags.String("screen", "", "directory of the prompts of the screen of a reel (docs/prompt/screen)")
	screenOut := flags.String("screen-out", "", "generated copy of the prompts of the screen of a reel")
	relatedSource := flags.String("related", "", "directory of the prompt and tool of the comparison of two fiches (docs/prompt/related)")
	relatedOut := flags.String("related-out", "", "generated copy of the prompt and tool of the comparison of two fiches")
	webSource := flags.String("web", "", "directory of the prompt of the web search (docs/prompt/web)")
	webOut := flags.String("web-out", "", "generated copy of the prompt of the web search")
	askedSource := flags.String("asked", "", "directory of the prompt of the web search that a capture note asks for (docs/prompt/asked)")
	askedOut := flags.String("asked-out", "", "generated copy of the prompt of the web search that a capture note asks for")
	compareSource := flags.String("compare", "", "directory of the prompt and tool of the comparison that a capture note asks for (docs/prompt/compare)")
	compareOut := flags.String("compare-out", "", "generated copy of the prompt and tool of the comparison that a capture note asks for")
	check := flags.Bool("check", false, "do not write: fail if the bundled file is not up to date")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if slices.Contains([]string{
		*schemasDir, *examplesDir, *out, *openAPIOut, *promptSource, *promptOut, *editionSource, *editionOut, *screenSource, *screenOut,
		*relatedSource, *relatedOut, *webSource, *webOut, *askedSource, *askedOut, *compareSource, *compareOut,
	}, "") {
		return errors.New("-schemas, -examples, -out, -openapi-out, -prompt, -prompt-out, -edition, -edition-out, -screen, -screen-out, -related, -related-out, -web, -web-out, -asked, -asked-out, -compare and -compare-out are required")
	}

	bundled, err := Bundle(*schemasDir, rootSchema)
	if err != nil {
		return err
	}
	count, err := ValidateExamples(bundled, *examplesDir)
	if err != nil {
		return err
	}
	components, err := OpenAPIComponents(*schemasDir)
	if err != nil {
		return err
	}

	source, err := os.ReadFile(*promptSource)
	if err != nil {
		return fmt.Errorf("read %s: %w", *promptSource, err)
	}
	prompt, err := PromptCopy(source)
	if err != nil {
		return err
	}
	edition, err := EditionCopy(*editionSource)
	if err != nil {
		return err
	}
	screen, err := ScreenCopy(*screenSource)
	if err != nil {
		return err
	}
	related, err := RelatedCopy(*relatedSource)
	if err != nil {
		return err
	}

	web, err := WebCopy(*webSource)
	if err != nil {
		return err
	}
	asked, err := WebCopy(*askedSource)
	if err != nil {
		return err
	}
	compare, err := CompareCopy(*compareSource)
	if err != nil {
		return err
	}

	outputs := []struct {
		path    string
		content []byte
	}{
		{*out, bundled},
		{*openAPIOut, components},
		{*promptOut, prompt},
		{*editionOut, edition},
		{*screenOut, screen},
		{*relatedOut, related},
		{*webOut, web},
		{*askedOut, asked},
		{*compareOut, compare},
	}
	for _, output := range outputs {
		if *check {
			current, err := os.ReadFile(output.path)
			if err != nil {
				return fmt.Errorf("read %s: %w", output.path, err)
			}
			if !bytes.Equal(current, output.content) {
				return fmt.Errorf("%s is out of date: run 'make generate'", output.path)
			}
			continue
		}
		if err := os.WriteFile(output.path, output.content, 0o644); err != nil { //nolint:gosec // a generated, versioned file
			return fmt.Errorf("write %s: %w", output.path, err)
		}
	}
	verb := "wrote"
	if *check {
		verb = "checked, up to date:"
	}
	fmt.Fprintf(stdout, "schemabundle: %s %s, %s, %s, %s, %s, %s, %s, %s and %s, %d examples valid\n", verb,
		*out, *openAPIOut, *promptOut, *editionOut, *screenOut, *relatedOut, *webOut, *askedOut, *compareOut, count)
	return nil
}
