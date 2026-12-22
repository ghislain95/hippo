package export

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// dateLayout writes the dates of the front matter in ISO 8601 UTC, as the API does (design D4).
const dateLayout = "2006-01-02T15:04:05Z"

// meta holds the fields of an item's front matter (RG-91, design D4). Names are as stored: only
// paths are cleaned.
type meta struct {
	Title    string
	URL      *string
	Type     *string // the content type's name
	TypeKey  *string
	Category []string // root first; empty in À trier
	// OtherCategories are the paths of the other categories, « Racine › Sous-catégorie ».
	OtherCategories []string
	Tags            []string
	CapturedAt      time.Time
	AnalyzedAt      *time.Time
	ID              string
	Private         bool
}

// frontMatter writes m as a YAML front matter, from its opening to its closing ---, without a
// final line feed. The keys and their order are fixed; url, type, type_key, other_categories and
// analyzed_at are left out without a value; category and tags are always present. Every string from the data
// is a JSON string, which is a valid YAML 1.2 double-quoted scalar: no value can break the
// YAML. Dates, the ULID and the flag are written plain: they hold no YAML indicator.
func frontMatter(m meta) string {
	var b strings.Builder
	b.WriteString("---\n")
	b.WriteString("title: " + yamlString(m.Title) + "\n")
	optional := func(key string, value *string) {
		if value != nil && *value != "" {
			b.WriteString(key + ": " + yamlString(*value) + "\n")
		}
	}
	optional("url", m.URL)
	optional("type", m.Type)
	optional("type_key", m.TypeKey)
	yamlList(&b, "category", m.Category)
	if len(m.OtherCategories) > 0 {
		yamlList(&b, "other_categories", m.OtherCategories)
	}
	yamlList(&b, "tags", m.Tags)
	b.WriteString("captured_at: " + m.CapturedAt.UTC().Format(dateLayout) + "\n")
	if m.AnalyzedAt != nil {
		b.WriteString("analyzed_at: " + m.AnalyzedAt.UTC().Format(dateLayout) + "\n")
	}
	b.WriteString("id: " + m.ID + "\n")
	if m.Private {
		b.WriteString("private: true\n")
	} else {
		b.WriteString("private: false\n")
	}
	b.WriteString("---")
	return b.String()
}

func yamlList(b *strings.Builder, key string, values []string) {
	if len(values) == 0 {
		b.WriteString(key + ": []\n")
		return
	}
	b.WriteString(key + ":\n")
	for _, value := range values {
		b.WriteString("  - " + yamlString(value) + "\n")
	}
}

// yamlString returns s as a JSON string, HTML characters as they are.
func yamlString(s string) string {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(s); err != nil {
		// Unreachable: encoding a string never fails, invalid UTF-8 becoming U+FFFD. An empty
		// scalar keeps the YAML valid all the same.
		return `""`
	}
	return yamlUnsafe.Replace(strings.TrimSuffix(buf.String(), "\n"))
}

// yamlUnsafe escapes what encoding/json writes raw but YAML does not accept in a scalar: DEL,
// the C1 controls and the non-characters U+FFFE and U+FFFF (YAML 1.2.2, « Character Set »).
// The escapes are the same in JSON and YAML.
var yamlUnsafe = func() *strings.Replacer {
	var pairs []string
	for _, r := range []rune{0x7f, 0xfffe, 0xffff} {
		pairs = append(pairs, string(r), fmt.Sprintf(`\u%04x`, r))
	}
	for r := rune(0x80); r <= 0x9f; r++ {
		pairs = append(pairs, string(r), fmt.Sprintf(`\u%04x`, r))
	}
	return strings.NewReplacer(pairs...)
}()
