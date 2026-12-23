package httpapi_test

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of GET /api/export (markdown-export, E4-10): one subtest per scenario of
// openspec/changes/markdown-export/specs/markdown-export/spec.md, named after it, grouped by
// requirement. The export fixtures read the time from a clock at 6 December 2026, 23:30 UTC,
// which is 7 December in Paris: every entry sits under exportRoot. The scenarios of the
// archive's content share one library, exported once (TestExportContent); those that count the
// archive's files, or break the server, have a fixture of their own.

const exportRoot = "hippo-export-2026-12-07/"

// exportNow is the clock of the export fixtures: 7 December 2026, 0:30 in Paris.
var exportNow = time.Date(2026, 12, 6, 23, 30, 0, 0, time.UTC)

// goldenFiches holds the expected Markdown of each fiche example (internal/export).
const goldenFiches = "../export/testdata/fiches"

// newExportFixture is newFixture on a server changed by setup, its clock at exportNow.
func newExportFixture(t *testing.T, setup ...serverSetup) fixture {
	t.Helper()
	var s serverSetup
	if len(setup) > 0 {
		s = setup[0]
	}
	f := newFixtureSetup(t, "", nil, s)
	f.clock.Set(exportNow)
	return f
}

// exportArchive is an archive answered by GET /api/export, read back.
type exportArchive struct {
	files map[string]*zip.File
}

// exportOf sends GET /api/export for the owner of token, checks its 200 and opens the archive.
func (f fixture) exportOf(t *testing.T, token string) (*http.Response, exportArchive) {
	t.Helper()
	resp := f.get(t, "/api/export", token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read the archive: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/export: status %d, body %s; want 200", resp.StatusCode, raw)
	}
	return resp, openArchive(t, raw)
}

// export is exportOf for the owner.
func (f fixture) export(t *testing.T) exportArchive {
	t.Helper()
	_, a := f.exportOf(t, testToken)
	return a
}

func openArchive(t *testing.T, raw []byte) exportArchive {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatalf("the archive does not open: %v", err)
	}
	a := exportArchive{files: map[string]*zip.File{}}
	for _, file := range zr.File {
		if _, twice := a.files[file.Name]; twice {
			t.Errorf("the entry %q is in the archive twice", file.Name)
		}
		a.files[file.Name] = file
	}
	return a
}

func (a exportArchive) names() []string {
	names := make([]string, 0, len(a.files))
	for name := range a.files {
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}

func (a exportArchive) markdown() []string {
	var names []string
	for _, name := range a.names() {
		if strings.HasSuffix(name, ".md") {
			names = append(names, name)
		}
	}
	return names
}

func (a exportArchive) read(t *testing.T, name string) string {
	t.Helper()
	file, ok := a.files[name]
	if !ok {
		t.Fatalf("no entry %q in %v", name, a.names())
	}
	r, err := file.Open()
	if err != nil {
		t.Fatalf("open %s: %v", name, err)
	}
	defer func() { _ = r.Close() }()
	data, err := io.ReadAll(r)
	if err != nil {
		t.Fatalf("read %s: %v", name, err)
	}
	return string(data)
}

// fileOf returns the name and the content of the Markdown file of the item id, found by the id
// of its front matter.
func (a exportArchive) fileOf(t *testing.T, id string) (name, body string) {
	t.Helper()
	for _, name := range a.markdown() {
		if body := a.read(t, name); strings.Contains(body, "\nid: "+id+"\n") {
			return name, body
		}
	}
	t.Fatalf("no file of the item %s in %v", id, a.markdown())
	return "", ""
}

// hasItem tells whether the archive holds a file of the item id.
func (a exportArchive) hasItem(t *testing.T, id string) bool {
	t.Helper()
	for _, name := range a.markdown() {
		if strings.Contains(a.read(t, name), "\nid: "+id+"\n") {
			return true
		}
	}
	return false
}

// holding lists the entries whose name or content contains value.
func (a exportArchive) holding(t *testing.T, value string) []string {
	t.Helper()
	var found []string
	for _, name := range a.names() {
		if strings.Contains(name, value) || strings.Contains(a.read(t, name), value) {
			found = append(found, name)
		}
	}
	return found
}

// frontMatterOf reads the front matter of an item's file: its keys in order, and the values of
// each, one for a scalar, the entries of a list (none for []).
func frontMatterOf(t *testing.T, body string) (keys []string, values map[string][]string) {
	t.Helper()
	rest, ok := strings.CutPrefix(body, "---\n")
	if !ok {
		t.Fatalf("the file does not start with a front matter:\n%s", body)
	}
	block, _, ok := strings.Cut(rest, "\n---\n")
	if !ok {
		t.Fatalf("the front matter does not end:\n%s", body)
	}
	values = map[string][]string{}
	last := ""
	for line := range strings.SplitSeq(block, "\n") {
		if item, isItem := strings.CutPrefix(line, "  - "); isItem && last != "" {
			values[last] = append(values[last], item)
			continue
		}
		key, value, found := strings.Cut(line, ":")
		if !found || key == "" || strings.ContainsAny(key, " \"") {
			t.Fatalf("the front matter line %q is not a key", line)
		}
		keys, last = append(keys, key), key
		switch value = strings.TrimPrefix(value, " "); value {
		case "", "[]":
			values[key] = []string{}
		default:
			values[key] = []string{value}
		}
	}
	return keys, values
}

// unquoted decodes a scalar of the front matter written as a JSON string, which is a valid YAML
// double-quoted scalar.
func unquoted(t *testing.T, value string) string {
	t.Helper()
	var s string
	if err := json.Unmarshal([]byte(value), &s); err != nil {
		t.Fatalf("the value %s is not a double-quoted scalar: %v", value, err)
	}
	return s
}

// headings lists the lines of an item's file, after its front matter, that start with #.
func headings(t *testing.T, body string) []string {
	t.Helper()
	_, after, ok := strings.Cut(strings.TrimPrefix(body, "---\n"), "\n---\n")
	if !ok {
		t.Fatalf("no front matter:\n%s", body)
	}
	var found []string
	for line := range strings.SplitSeq(after, "\n") {
		if strings.HasPrefix(line, "#") {
			found = append(found, line)
		}
	}
	return found
}

// fichePart is what follows the title of an item's file without images, note nor annotations:
// its fiche.
func fichePart(t *testing.T, body, title string) string {
	t.Helper()
	_, fiche, ok := strings.Cut(body, "\n# "+title+"\n\n")
	if !ok {
		t.Fatalf("no title %q:\n%s", title, body)
	}
	return fiche
}

func golden(t *testing.T, template string) string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(goldenFiches, template+".md"))
	if err != nil {
		t.Fatalf("read the golden file: %v", err)
	}
	return string(raw)
}

// exampleFiche reads the fiche of the example of template (docs/prompt/schemas/examples).
func exampleFiche(t *testing.T, template string) map[string]any {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(ficheExamples, template+".json"))
	if err != nil {
		t.Fatalf("read the example: %v", err)
	}
	var example struct {
		Fiche map[string]any `json:"fiche"`
	}
	if err := json.Unmarshal(raw, &example); err != nil {
		t.Fatalf("decode the example: %v", err)
	}
	return example.Fiche
}

func jsonOf(t *testing.T, v any) string {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// seedImage is the image file of a seeded item.
type seedImage struct {
	mime, ext string
	data      []byte
}

var (
	jpegImage = func(data string) *seedImage { return &seedImage{"image/jpeg", "jpg", []byte(data)} }
	pngImage  = func(data string) *seedImage { return &seedImage{"image/png", "png", []byte(data)} }
	heicImage = func(data string) *seedImage { return &seedImage{"image/heic", "heic", []byte(data)} }
)

// seed is an item of the export scenarios, written through the store and the storetest
// helpers; its image file is written to the assets directory as a capture leaves it.
type seed struct {
	kind        string // link unless set
	title       string // the note's text for a note
	url         string // a URL of its own unless set, for a link
	note        *string
	private     bool
	image       *seedImage
	category    *int64
	extracted   string // the extracted content of a link, written by its extraction
	analysed    bool
	typeKey     string
	fiche       string
	annotations *string
	failed      bool
}

// seeded is a seeded item: its id and the id of its image.
type seeded struct{ id, assetID string }

// seed captures s for userID a minute after the previous capture.
func (f fixture) seed(t *testing.T, userID string, s seed) seeded {
	t.Helper()
	ctx := context.Background()
	f.clock.Advance(time.Minute)
	in := store.NewItem{Kind: s.kind, Source: "share", Status: "queued", Title: s.title, UserNote: s.note, IsPrivate: s.private}
	switch s.kind {
	case "", "link":
		in.Kind = "link"
		url := s.url
		if url == "" {
			url = fmt.Sprintf("https://example.com/export/%d", f.clock.Now().UnixNano())
		}
		in.URL, in.NormalizedURL = &url, &url
	case "note":
		in.UserNote = &s.title
	}
	if s.image != nil {
		id, err := f.store.NewID()
		if err != nil {
			t.Fatalf("NewID: %v", err)
		}
		rel := userID + "/" + id + "." + s.image.ext
		if err := os.MkdirAll(filepath.Join(f.assetsDir, userID), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(f.assetsDir, filepath.FromSlash(rel)), s.image.data, 0o640); err != nil {
			t.Fatal(err)
		}
		in.Asset = &store.NewAsset{ID: id, Path: rel, MimeType: s.image.mime, SizeBytes: int64(len(s.image.data))}
	}
	item, _, err := f.store.CaptureItem(ctx, userID, in, nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	out := seeded{id: item.ID}
	if len(item.Assets) > 0 {
		out.assetID = item.Assets[0].ID
	}
	if s.extracted != "" {
		if written, err := f.store.WriteExtraction(ctx, userID, item.ID, store.Extraction{Mode: "full", ContentText: &s.extracted}); err != nil || !written {
			t.Fatalf("WriteExtraction = %v, %v", written, err)
		}
	}
	if s.category != nil {
		storetest.SetItemCategory(t, f.dbPath, userID, item.ID, s.category)
	}
	if s.analysed {
		at := f.clock.Now()
		storetest.SetAnalysisState(t, f.dbPath, userID, item.ID, "analyzed", &at, 0)
	}
	if s.failed {
		storetest.SetAnalysisState(t, f.dbPath, userID, item.ID, "failed", nil, 3)
	}
	if s.typeKey != "" {
		storetest.SetItemType(t, f.dbPath, userID, item.ID, s.typeKey)
	}
	if s.fiche != "" {
		storetest.SetFicheJSON(t, f.dbPath, userID, item.ID, s.fiche)
	}
	if s.annotations != nil {
		storetest.SetAnnotations(t, f.dbPath, userID, item.ID, s.annotations)
	}
	return out
}

// rootCategory adds a root category of userID, active or proposed.
func (f fixture) rootCategory(t *testing.T, userID, name, status string) int64 {
	t.Helper()
	return storetest.AddCategory(t, f.dbPath, userID, storetest.NewCategory{Name: name, Status: status})
}

func (f fixture) subCategory(t *testing.T, userID, name string, parent int64) int64 {
	t.Helper()
	return storetest.AddCategory(t, f.dbPath, userID, storetest.NewCategory{Name: name, ParentID: &parent, Status: "active"})
}

// wantMarkdown checks the Markdown files of an archive.
func wantMarkdown(t *testing.T, a exportArchive, want ...string) {
	t.Helper()
	slices.Sort(want)
	if got := a.markdown(); !slices.Equal(got, want) {
		t.Errorf("Markdown files = %v, want %v", got, want)
	}
}

func wantContains(t *testing.T, body string, want ...string) {
	t.Helper()
	for _, w := range want {
		if !strings.Contains(body, w) {
			t.Errorf("the file lacks %q:\n%s", w, body)
		}
	}
}

func TestExportArchive(t *testing.T) {
	t.Parallel()
	t.Run("The export answers a zip archive of the user's live items", func(t *testing.T) {
		t.Run("The archive holds one Markdown file per live item", func(t *testing.T) {
			f := newExportFixture(t)
			f.seed(t, f.userID, seed{title: "Un lien"})
			f.seed(t, f.userID, seed{kind: "image", title: "Une image", image: pngImage("png bytes")})
			f.seed(t, f.userID, seed{kind: "note", title: "Une note"})
			resp, a := f.exportOf(t, testToken)
			if got := resp.Header.Get("Content-Type"); got != "application/zip" {
				t.Errorf("Content-Type = %q, want application/zip", got)
			}
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control = %q, want no-store", got)
			}
			if got, ok := resp.Header["Content-Length"]; ok || resp.ContentLength != -1 {
				t.Errorf("Content-Length = %v (%d), want none", got, resp.ContentLength)
			}
			if got := a.markdown(); len(got) != 3 {
				t.Errorf("Markdown files = %v, want 3", got)
			}
			for _, name := range a.names() {
				if !strings.HasPrefix(name, exportRoot) {
					t.Errorf("the entry %q is outside the root folder", name)
				}
			}
		})

		t.Run("The archive is named after the Paris date", func(t *testing.T) {
			f := newExportFixture(t)
			f.seed(t, f.userID, seed{title: "Un lien"})
			f.clock.Set(exportNow)
			resp, a := f.exportOf(t, testToken)
			if got, want := resp.Header.Get("Content-Disposition"), `attachment; filename="hippo-export-2026-12-07.zip"`; got != want {
				t.Errorf("Content-Disposition = %q, want %q", got, want)
			}
			wantMarkdown(t, a, exportRoot+"À trier/Un lien.md")
		})

		t.Run("A deleted item is not exported", func(t *testing.T) {
			f := newExportFixture(t)
			kept := f.seed(t, f.userID, seed{title: "Gardé"})
			gone := f.seed(t, f.userID, seed{kind: "image", title: "marker supprimé", note: ptrTo("marker note"), image: pngImage("marker image")})
			f.deleted(t, gone.id)
			a := f.export(t)
			wantMarkdown(t, a, exportRoot+"À trier/Gardé.md")
			if found := a.holding(t, "marker"); len(found) != 0 {
				t.Errorf("entries %v hold the deleted item", found)
			}
			if found := a.holding(t, gone.assetID); len(found) != 0 || a.hasItem(t, gone.id) || !a.hasItem(t, kept.id) {
				t.Errorf("entries %v name the deleted item's image", found)
			}
		})

		t.Run("A user without items gets an empty archive", func(t *testing.T) {
			f := newExportFixture(t)
			if a := f.export(t); len(a.markdown()) != 0 {
				t.Errorf("entries = %v, want no Markdown file", a.names())
			}
		})
	})
}

// exportLibrary is the library of TestExportContent: one item per scenario of the archive's content,
// each found by its id.
type exportLibrary struct {
	java, spring, jardinage, ciSlash, ciDash, imagesCategory int64
	fourthLevel                                              int64 // Tech › Dev › Java › Spring Boot
	ia, infra, models                                        int64 // « Modèles » under « IA »

	analysedLink, waitingNote, yamlTitle, orderedLink, analysedNote seeded
	templates                                                       map[string]seeded
	typeChanged, emptyTutorial, waitingLink, failedItem             seeded
	privateAnalysed, privateImage, extractedAnalysed                seeded
	extractedWaiting, springImage, heic, sharpTitle, dotNet         seeded
	dots, threeDots, goLower, goUpper, cafeNFC, cafeNFD             seeded
	inCIDash, inImages, longTitle, headingSummary, inertSyntax      seeded
	boldAndCode, multiLineWarning, fencedCode, place, linkLabel     seeded
	markdownAnnotations, openFence, imageInAnotherCategory          seeded
	inJardinage, inGoneCategory, deepImage                          seeded
	inSeveral, alsoInGoneCategory                                   seeded
	all                                                             []string // every item seeded
}

const (
	yamlBreakingTitle = "Spring: \"le\" guide\n---"
	extractedMarker   = "marker-du-contenu-extrait"
	transcriptMarker  = "marker-de-la-transcription"
	screenTextMarker  = "marker-du-texte-a-l-ecran"
	screenShownMarker = "marker-de-ce-qui-est-montre"
	headingSummary    = "Résumé.\n# Titre\n---"
	inertSummary      = "Texte <script>x</script> fin.\nLien [[Page]] et voir #astuce.\nPrix de $5 à $10.\n" +
		"Note %%caché%% et ==surligné== ici."
	boldAndCodeSummary = "Lire **important** puis `go test -run X*` ensuite."
	codeWithFence      = "Voici :\n```\nbloc\n```\n"
)

// seedLibrary seeds the library of TestExportContent for the owner.
func (f fixture) seedLibrary(t *testing.T) exportLibrary {
	t.Helper()
	u := f.userID
	var l exportLibrary
	add := func(s seed) seeded {
		t.Helper()
		item := f.seed(t, u, s)
		l.all = append(l.all, item.id)
		return item
	}
	l.java = f.rootCategory(t, u, "Java", "active")
	l.spring = f.subCategory(t, u, "Spring", l.java)
	l.jardinage = f.rootCategory(t, u, "Jardinage", "proposed")
	l.ciSlash = f.rootCategory(t, u, "CI/CD", "active")
	l.ciDash = f.rootCategory(t, u, "CI-CD", "active")
	l.imagesCategory = f.rootCategory(t, u, "Images", "active")
	l.fourthLevel = f.subCategory(t, u, "Spring Boot",
		f.subCategory(t, u, "Java", f.subCategory(t, u, "Dev", f.rootCategory(t, u, "Tech", "active"))))
	gone := f.rootCategory(t, u, "Disparue", "active")
	dotNet := f.rootCategory(t, u, ".NET", "active")
	points := f.rootCategory(t, u, "Points", "active")
	casse := f.rootCategory(t, u, "Casse", "active")
	normalisation := f.rootCategory(t, u, "Normalisation", "active")
	divers := f.rootCategory(t, u, "Divers", "active")

	// The content type of the scenario is « Article tech ».
	wantType(t, f.patchType(t, testToken, "tech_article", `{"name": "Article tech"}`), http.StatusOK)
	l.analysedLink = add(seed{
		title: "Spring Boot", category: &l.spring, analysed: true, typeKey: "tech_article",
		fiche: jsonOf(t, exampleFiche(t, "tech_article")),
	})
	f.tag(t, u, "spring-boot", l.analysedLink.id)
	f.tag(t, u, "java", l.analysedLink.id)
	f.paid(t, l.analysedLink.id, 0.0014) // its cost is not exported (RG-91, RG-105)
	l.waitingNote = add(seed{kind: "note", title: "Une note en attente"})
	l.yamlTitle = add(seed{title: yamlBreakingTitle})
	l.orderedLink = add(seed{
		title: "Lien ordonné", image: jpegImage("preview"), note: ptrTo("Ma note de capture"), analysed: true, typeKey: "tip",
		fiche: jsonOf(t, exampleFiche(t, "tip")), annotations: ptrTo("Mes annotations"),
	})
	l.analysedNote = add(seed{
		kind: "note", title: "Mon idée à moi", analysed: true, typeKey: "note", fiche: jsonOf(t, exampleFiche(t, "note")),
	})
	l.templates = map[string]seeded{}
	for _, template := range []string{"tech_article", "tutorial", "tip", "recipe", "place", "resource", "note", "generic"} {
		l.templates[template] = add(seed{
			title: "Fiche " + template, analysed: true, typeKey: template, fiche: jsonOf(t, exampleFiche(t, template)),
		})
	}
	l.typeChanged = add(seed{title: "Recette devenue astuce", analysed: true, typeKey: "recipe", fiche: jsonOf(t, exampleFiche(t, "recipe"))})
	f.patchOK(t, l.typeChanged.id, `{"content_type": "tip"}`)
	tutorial := exampleFiche(t, "tutorial")
	tutorial["expected_result"], tutorial["troubleshooting"] = nil, []any{}
	l.emptyTutorial = add(seed{title: "Tuto incomplet", analysed: true, typeKey: "tutorial", fiche: jsonOf(t, tutorial)})
	l.waitingLink = add(seed{title: "Lien en attente", note: ptrTo("À lire ce soir"), extracted: "Le contenu extrait."})
	l.failedItem = add(seed{title: "Lien en échec", extracted: "Le contenu extrait.", failed: true, annotations: ptrTo("Pourquoi ?")})
	l.privateAnalysed = add(seed{
		title: "Analysé puis privé", analysed: true, typeKey: "generic", fiche: jsonOf(t, exampleFiche(t, "generic")),
	})
	f.private(t, l.privateAnalysed.id, true)
	l.privateImage = add(seed{kind: "image", title: "Image privée", image: pngImage("private png"), note: ptrTo("Ma note privée"), private: true})
	l.extractedAnalysed = add(seed{
		title: "Lien analysé extrait", extracted: "Début " + extractedMarker + " fin.", analysed: true, typeKey: "generic",
		fiche: jsonOf(t, exampleFiche(t, "generic")),
	})
	storetest.GiveVoice(t, f.store, f.userID, l.extractedAnalysed.id, f.clock.Now(), store.VoiceRead, transcriptMarker, 0.004)
	storetest.GiveScreen(t, f.store, f.userID, l.extractedAnalysed.id, f.clock.Now(), store.ScreenRead, screenTextMarker, screenShownMarker, 0.003)
	l.extractedWaiting = add(seed{title: "Lien extrait en attente", extracted: extractedMarker})
	l.springImage = add(seed{kind: "image", title: "Image Spring", image: jpegImage("jpeg bytes of spring"), category: &l.spring})
	l.deepImage = add(seed{kind: "image", title: "Image profonde", image: jpegImage("jpeg bytes of the fourth level"), category: &l.fourthLevel})
	l.heic = add(seed{kind: "image", title: "Image HEIC", image: heicImage("heic original bytes")})
	l.sharpTitle = add(seed{title: "C# 12 : quoi de neuf ?", category: &l.ciSlash})
	l.dotNet = add(seed{title: "Les nouveautés", category: &dotNet})
	l.dots = add(seed{title: "..", category: &points})
	l.threeDots = add(seed{title: "...", category: &points})
	l.goLower = add(seed{title: "Go", category: &casse})
	l.goUpper = add(seed{title: "GO", category: &casse})
	l.cafeNFC = add(seed{title: "Caf\u00e9", category: &normalisation})
	l.cafeNFD = add(seed{title: "Cafe\u0301", category: &normalisation})
	l.inCIDash = add(seed{title: "Pipeline", category: &l.ciDash})
	l.inImages = add(seed{title: "Retouche", category: &l.imagesCategory})
	l.imageInAnotherCategory = add(seed{kind: "image", title: "Photo rangée", image: pngImage("png of divers"), category: &divers})
	l.longTitle = add(seed{title: strings.Repeat("é", 200)})
	generic := func(summary string) string {
		fiche := exampleFiche(t, "generic")
		fiche["summary"] = summary
		return jsonOf(t, fiche)
	}
	l.headingSummary = add(seed{title: "Titres dans le résumé", analysed: true, typeKey: "generic", fiche: generic(headingSummary)})
	l.inertSyntax = add(seed{title: "Syntaxe inerte", analysed: true, typeKey: "generic", fiche: generic(inertSummary)})
	l.boldAndCode = add(seed{title: "Gras et code", analysed: true, typeKey: "generic", fiche: generic(boldAndCodeSummary)})
	tip := exampleFiche(t, "tip")
	tip["warnings"] = []any{"Premier avertissement\n- autre", "Second avertissement"}
	l.multiLineWarning = add(seed{title: "Astuce à deux lignes", analysed: true, typeKey: "tip", fiche: jsonOf(t, tip)})
	tutorial = exampleFiche(t, "tutorial")
	tutorial["steps"] = []any{map[string]any{"title": "Écrire", "body": "Le bloc.", "code": []any{
		map[string]any{"language": "markdown", "code": codeWithFence, "caption": nil},
		map[string]any{"language": "shell `zsh`", "code": "echo ok\n", "caption": nil},
	}}}
	l.fencedCode = add(seed{title: "Code clôturé", analysed: true, typeKey: "tutorial", fiche: jsonOf(t, tutorial)})
	place := exampleFiche(t, "place")
	place["maps_query"] = "Café (Lyon) & co"
	l.place = add(seed{title: "Un café", analysed: true, typeKey: "place", fiche: jsonOf(t, place)})
	article := exampleFiche(t, "tech_article")
	article["links"] = []any{map[string]any{"label": "JEP [draft]", "url": "https://openjdk.org/jeps/1 (x)"}}
	l.linkLabel = add(seed{title: "Lien à crochets", analysed: true, typeKey: "tech_article", fiche: jsonOf(t, article)})
	l.markdownAnnotations = add(seed{title: "Annotations en Markdown", annotations: ptrTo("- à tester\n# idée")})
	l.openFence = add(seed{title: "Clôture ouverte", note: ptrTo("Début\n```go\nx := 1"), annotations: ptrTo("Après")})
	l.inJardinage = add(seed{title: "Semis", category: &l.jardinage})
	// Its category row is deleted under it: neither the tree nor the tree read again holds it.
	l.inGoneCategory = add(seed{title: "Catégorie disparue", category: &gone})
	l.ia, l.infra = f.categoryID(t, "IA"), f.rootCategory(t, u, "Infra", "active")
	l.models = f.categoryID(t, "Modèles")
	l.inSeveral = add(seed{title: "Rangé à trois endroits", category: &l.ia})
	storetest.SetSecondaryCategories(t, f.dbPath, u, l.inSeveral.id, l.infra, l.models)
	l.alsoInGoneCategory = add(seed{title: "Autre catégorie disparue", category: &l.ia})
	storetest.SetSecondaryCategories(t, f.dbPath, u, l.alsoInGoneCategory.id, gone)
	storetest.DeleteCategory(t, f.dbPath, u, gone)
	return l
}

// TestExportContent exports one library and checks each scenario of the archive's content on
// its own item.
func TestExportContent(t *testing.T) {
	t.Parallel()
	f := newExportFixture(t)
	l := f.seedLibrary(t)
	a := f.export(t)
	file := func(t *testing.T, s seeded) (string, string) {
		t.Helper()
		return a.fileOf(t, s.id)
	}
	wantIn := func(t *testing.T, s seeded, folder string) string {
		t.Helper()
		name, body := file(t, s)
		if dir := filepath.ToSlash(filepath.Dir(name)) + "/"; dir != exportRoot+folder {
			t.Errorf("the file %q is under %q, want %q", name, dir, exportRoot+folder)
		}
		return body
	}

	t.Run("Each item is in the folder of its category", func(t *testing.T) {
		t.Run("An item in a sub-category is in its nested folder", func(t *testing.T) {
			wantIn(t, l.analysedLink, "Java/Spring/")
		})
		t.Run("An item at the fourth level is in its nested folder", func(t *testing.T) {
			body := wantIn(t, l.deepImage, "Tech/Dev/Java/Spring Boot/")
			_, values := frontMatterOf(t, body)
			if want := []string{`"Tech"`, `"Dev"`, `"Java"`, `"Spring Boot"`}; !slices.Equal(values["category"], want) {
				t.Errorf("category = %v, want %v", values["category"], want)
			}
			wantContains(t, body, "\n![Image](../../../../images/"+l.deepImage.assetID+".jpg)\n")
		})
		t.Run("An item in several categories has one file", func(t *testing.T) {
			wantIn(t, l.inSeveral, "IA/")
			if got := a.holding(t, "id: "+l.inSeveral.id); len(got) != 1 {
				t.Errorf("files %v, want one", got)
			}
		})
		t.Run("An item in a proposed category is in its folder", func(t *testing.T) {
			wantIn(t, l.inJardinage, "Jardinage/")
		})
		t.Run("An item without a category is in À trier", func(t *testing.T) {
			wantIn(t, l.privateImage, "À trier/")
		})
		t.Run("An item whose category is gone is in À trier", func(t *testing.T) {
			wantIn(t, l.inGoneCategory, "À trier/")
			if got := len(a.markdown()); got != len(l.all) {
				t.Errorf("%d Markdown files, want %d: the archive is not complete", got, len(l.all))
			}
			for _, id := range l.all {
				if !a.hasItem(t, id) {
					t.Errorf("the item %s is not in the archive", id)
				}
			}
		})
	})

	t.Run("The front matter holds the item's fields and nothing else", func(t *testing.T) {
		t.Run("An analysed link has every field", func(t *testing.T) {
			_, body := file(t, l.analysedLink)
			keys, values := frontMatterOf(t, body)
			want := []string{"title", "url", "type", "type_key", "category", "tags", "captured_at", "analyzed_at", "id", "private"}
			if !slices.Equal(keys, want) {
				t.Errorf("keys = %v, want %v", keys, want)
			}
			for key, value := range map[string][]string{
				"type": {`"Article tech"`}, "type_key": {`"tech_article"`}, "category": {`"Java"`, `"Spring"`},
				"id": {l.analysedLink.id}, "private": {"false"},
			} {
				if !slices.Equal(values[key], value) {
					t.Errorf("%s = %v, want %v", key, values[key], value)
				}
			}
			if tags := values["tags"]; len(tags) != 2 || !slices.Contains(tags, `"java"`) || !slices.Contains(tags, `"spring-boot"`) {
				t.Errorf("tags = %v, want java and spring-boot", tags)
			}
			for _, key := range []string{"captured_at", "analyzed_at"} {
				if _, err := time.Parse("2006-01-02T15:04:05Z", values[key][0]); err != nil {
					t.Errorf("%s = %v, want an ISO 8601 UTC date", key, values[key])
				}
			}
			if url := unquoted(t, values["url"][0]); !strings.HasPrefix(url, "https://example.com/export/") {
				t.Errorf("url = %q", url)
			}
		})

		t.Run("The other categories are in the front matter", func(t *testing.T) {
			_, body := file(t, l.inSeveral)
			keys, values := frontMatterOf(t, body)
			at := slices.Index(keys, "other_categories")
			if at < 1 || at+1 >= len(keys) || keys[at-1] != "category" || keys[at+1] != "tags" {
				t.Errorf("keys = %v, want other_categories between category and tags", keys)
			}
			if want := []string{`"IA"`}; !slices.Equal(values["category"], want) {
				t.Errorf("category = %v, want %v", values["category"], want)
			}
			// In the order of the ids, that of the contract.
			if want := []string{`"IA › Modèles"`, `"Infra"`}; !slices.Equal(values["other_categories"], want) {
				t.Errorf("other_categories = %v, want %v", values["other_categories"], want)
			}
		})

		t.Run("another category gone is left out", func(t *testing.T) {
			_, body := file(t, l.alsoInGoneCategory)
			if keys, _ := frontMatterOf(t, body); slices.Contains(keys, "other_categories") {
				t.Errorf("keys = %v, want no other_categories", keys)
			}
		})

		t.Run("A waiting note has no url, type nor analysis date", func(t *testing.T) {
			_, body := file(t, l.waitingNote)
			keys, values := frontMatterOf(t, body)
			for _, key := range []string{"url", "type", "type_key", "analyzed_at"} {
				if slices.Contains(keys, key) {
					t.Errorf("the front matter holds %s: %v", key, keys)
				}
			}
			if got, ok := values["category"]; !ok || len(got) != 0 || !strings.Contains(body, "\ncategory: []\n") {
				t.Errorf("category = %v, want an empty list", got)
			}
		})

		t.Run("A front matter value cannot break the YAML", func(t *testing.T) {
			_, body := file(t, l.yamlTitle)
			keys, values := frontMatterOf(t, body)
			if len(keys) == 0 || keys[0] != "title" || keys[len(keys)-1] != "private" {
				t.Fatalf("keys = %v, want title to private", keys)
			}
			if got := unquoted(t, values["title"][0]); got != yamlBreakingTitle {
				t.Errorf("title reads back %q, want %q", got, yamlBreakingTitle)
			}
		})
	})

	t.Run("An item's file follows a fixed order", func(t *testing.T) {
		t.Run("An analysed link reads in order", func(t *testing.T) {
			_, body := file(t, l.orderedLink)
			parts := []string{
				"\n# Lien ordonné\n", "\n![Image](../images/" + l.orderedLink.assetID + ".jpg)\n",
				"\n## Note de capture\n\nMa note de capture\n", "\n## Astuce\n", "\n## Annotations\n\nMes annotations\n",
			}
			at := 0
			for _, part := range parts {
				i := strings.Index(body[at:], part)
				if i < 0 {
					t.Fatalf("%q missing or out of order:\n%s", part, body)
				}
				at += i + len(part)
			}
		})

		t.Run("A note's text is under « Note »", func(t *testing.T) {
			_, body := file(t, l.analysedNote)
			wantContains(t, body, "\n## Note\n\nMon idée à moi\n")
			if strings.Contains(body, "Note de capture") {
				t.Errorf("the note's file holds « Note de capture »:\n%s", body)
			}
		})
	})

	t.Run("The fiche is rendered by its own template", func(t *testing.T) {
		for _, c := range []struct{ scenario, template string }{
			{"The tech_article example is rendered", "tech_article"},
			{"The tutorial example is rendered", "tutorial"},
			{"The tip example is rendered", "tip"},
			{"The recipe example is rendered", "recipe"},
			{"The place example is rendered", "place"},
			{"The resource example is rendered", "resource"},
			{"The note example is rendered", "note"},
			{"The generic example is rendered", "generic"},
		} {
			t.Run(c.scenario, func(t *testing.T) {
				_, body := file(t, l.templates[c.template])
				if got, want := fichePart(t, body, "Fiche "+c.template), golden(t, c.template); got != want {
					t.Errorf("fiche =\n%s\nwant\n%s", got, want)
				}
				switch c.template {
				case "recipe":
					wantContains(t, body, "\n- [ ] 200 g spaghetti\n")
				case "place":
					wantContains(t, body, "[Ouvrir dans Plans](https://maps.apple.com/?q=")
				}
			})
		}

		t.Run("A fiche keeps its template after a change of type", func(t *testing.T) {
			_, body := file(t, l.typeChanged)
			if got, want := fichePart(t, body, "Recette devenue astuce"), golden(t, "recipe"); got != want {
				t.Errorf("fiche =\n%s\nwant\n%s", got, want)
			}
			wantContains(t, body, "\ntype_key: \"tip\"\n")
		})
	})

	t.Run("Empty fiche fields are left out", func(t *testing.T) {
		t.Run("A tutorial without expected result nor troubleshooting", func(t *testing.T) {
			_, body := file(t, l.emptyTutorial)
			wantContains(t, body, "\n## Objectif\n")
			for _, label := range []string{"Résultat attendu", "Dépannage"} {
				if strings.Contains(body, label) {
					t.Errorf("the file holds « %s »:\n%s", label, body)
				}
			}
		})
	})

	t.Run("An item without fiche is exported without body", func(t *testing.T) {
		t.Run("A link waiting for its analysis has no fiche part", func(t *testing.T) {
			_, body := file(t, l.waitingLink)
			if got, want := headings(t, body), []string{"# Lien en attente", "## Note de capture"}; !slices.Equal(got, want) {
				t.Errorf("headings = %v, want %v", got, want)
			}
		})
		t.Run("A failed item keeps its annotations", func(t *testing.T) {
			_, body := file(t, l.failedItem)
			if got, want := headings(t, body), []string{"# Lien en échec", "## Annotations"}; !slices.Equal(got, want) {
				t.Errorf("headings = %v, want %v", got, want)
			}
		})
	})

	t.Run("Private items are exported", func(t *testing.T) {
		t.Run("A private item analysed before it was made private keeps its fiche", func(t *testing.T) {
			_, body := file(t, l.privateAnalysed)
			wantContains(t, body, "\nprivate: true\n", "\n## En bref\n")
		})
		t.Run("A private image never analysed is exported with its image", func(t *testing.T) {
			body := wantIn(t, l.privateImage, "À trier/")
			wantContains(t, body, "\nprivate: true\n", "\n![Image](../images/"+l.privateImage.assetID+".png)\n",
				"\n## Note de capture\n\nMa note privée\n")
		})
	})

	t.Run("The extracted text is never exported", func(t *testing.T) {
		t.Run("No extracted text in the archive", func(t *testing.T) {
			if !a.hasItem(t, l.extractedAnalysed.id) || !a.hasItem(t, l.extractedWaiting.id) {
				t.Fatal("the links with an extracted content are not exported")
			}
			if found := a.holding(t, extractedMarker); len(found) != 0 {
				t.Errorf("entries %v hold the extracted content", found)
			}
		})
		t.Run("No transcript in the archive", func(t *testing.T) {
			if item := f.storedItem(t, f.userID, l.extractedAnalysed.id); item.Transcript == nil || *item.Transcript != transcriptMarker {
				t.Fatalf("transcript = %v, want the marker", item.Transcript)
			}
			if found := a.holding(t, transcriptMarker); len(found) != 0 {
				t.Errorf("entries %v hold the transcript", found)
			}
		})
		t.Run("No screen text in the archive", func(t *testing.T) {
			if item := f.storedItem(t, f.userID, l.extractedAnalysed.id); item.ScreenText == nil || *item.ScreenText != screenTextMarker ||
				item.ScreenShown == nil || *item.ScreenShown != screenShownMarker {
				t.Fatalf("screen %v, %v; want the markers", item.ScreenText, item.ScreenShown)
			}
			for _, marker := range []string{screenTextMarker, screenShownMarker} {
				if found := a.holding(t, marker); len(found) != 0 {
					t.Errorf("entries %v hold %q", found, marker)
				}
			}
		})
	})

	t.Run("Images are exported unchanged and embedded by a relative path", func(t *testing.T) {
		t.Run("An image in a sub-category is embedded from two levels down", func(t *testing.T) {
			body := wantIn(t, l.springImage, "Java/Spring/")
			wantContains(t, body, "\n![Image](../../images/"+l.springImage.assetID+".jpg)\n")
			onDisk, err := os.ReadFile(filepath.Join(f.assetsDir, f.userID, l.springImage.assetID+".jpg"))
			if err != nil {
				t.Fatal(err)
			}
			if got := a.read(t, exportRoot+"images/"+l.springImage.assetID+".jpg"); got != string(onDisk) {
				t.Errorf("the image entry holds %q, want the file's bytes %q", got, onDisk)
			}
		})
		t.Run("An image in À trier is embedded from one level down", func(t *testing.T) {
			body := wantIn(t, l.privateImage, "À trier/")
			wantContains(t, body, "\n![Image](../images/"+l.privateImage.assetID+".png)\n")
		})
	})

	t.Run("HEIC images are linked, not embedded", func(t *testing.T) {
		t.Run("A HEIC image is linked", func(t *testing.T) {
			_, body := file(t, l.heic)
			wantContains(t, body, "\n[Image (HEIC)](../images/"+l.heic.assetID+".heic)\n")
			if strings.Contains(body, "![") {
				t.Errorf("the HEIC image is embedded:\n%s", body)
			}
			if got := a.read(t, exportRoot+"images/"+l.heic.assetID+".heic"); got != "heic original bytes" {
				t.Errorf("the HEIC entry holds %q, want the original bytes", got)
			}
		})
	})

	t.Run("Folder and file names hold no forbidden character", func(t *testing.T) {
		t.Run("Separators and Obsidian characters are replaced", func(t *testing.T) {
			if name, _ := file(t, l.sharpTitle); name != exportRoot+"CI-CD/C- 12 - quoi de neuf -.md" {
				t.Errorf("file = %q, want CI-CD/C- 12 - quoi de neuf -.md", name)
			}
		})
	})

	t.Run("No name is hidden or leaves its folder", func(t *testing.T) {
		t.Run("A category starting with a dot is visible", func(t *testing.T) {
			wantIn(t, l.dotNet, "NET/")
		})
		t.Run("A title of dots does not climb the tree", func(t *testing.T) {
			first, _ := file(t, l.dots)
			second, _ := file(t, l.threeDots)
			if first != exportRoot+"Points/Sans titre.md" || second != exportRoot+"Points/Sans titre ("+l.threeDots.id[20:]+").md" {
				t.Errorf("files = %q and %q, want Points/Sans titre.md and its suffixed twin", first, second)
			}
			for _, name := range a.names() {
				if slices.Contains(strings.Split(name, "/"), "..") {
					t.Errorf("the entry %q holds a .. component", name)
				}
			}
		})
	})

	t.Run("Two names never collide on the iPhone", func(t *testing.T) {
		t.Run("Titles that differ by case get a suffix", func(t *testing.T) {
			lower, _ := file(t, l.goLower)
			upper, _ := file(t, l.goUpper)
			if lower != exportRoot+"Casse/Go.md" || upper != exportRoot+"Casse/GO ("+l.goUpper.id[20:]+").md" {
				t.Errorf("files = %q and %q", lower, upper)
			}
		})
		t.Run("Titles that differ by normalisation get a suffix", func(t *testing.T) {
			nfc, _ := file(t, l.cafeNFC)
			nfd, _ := file(t, l.cafeNFD)
			if nfc != exportRoot+"Normalisation/Caf\u00e9.md" || nfd != exportRoot+"Normalisation/Caf\u00e9 ("+l.cafeNFD.id[20:]+").md" {
				t.Errorf("files = %q and %q, want two NFC names, the second suffixed", nfc, nfd)
			}
		})
		t.Run("Categories that clean to the same name get a suffix", func(t *testing.T) {
			wantIn(t, l.sharpTitle, "CI-CD/")
			wantIn(t, l.inCIDash, fmt.Sprintf("CI-CD (%d)/", l.ciDash))
		})
	})

	t.Run("Category names never merge with the reserved folders", func(t *testing.T) {
		t.Run("A category named Images keeps its own folder", func(t *testing.T) {
			wantIn(t, l.inImages, fmt.Sprintf("Images (%d)/", l.imagesCategory))
			images := 0
			for _, name := range a.names() {
				rest, ok := strings.CutPrefix(name, exportRoot+"images/")
				if !ok {
					continue
				}
				images++
				if strings.Contains(rest, "/") || strings.HasSuffix(rest, ".md") {
					t.Errorf("images/ holds %q, not an image file", rest)
				}
			}
			if images < 5 {
				t.Errorf("images/ holds %d files, want the images of the library", images)
			}
		})
	})

	t.Run("Names are cut to fit the file system", func(t *testing.T) {
		t.Run("A very long title is cut", func(t *testing.T) {
			if name, _ := file(t, l.longTitle); name != exportRoot+"À trier/"+strings.Repeat("é", 60)+".md" {
				t.Errorf("file = %q, want 60 times é", name)
			}
		})
	})

	t.Run("AI text cannot break the Markdown", func(t *testing.T) {
		t.Run("A heading-like line stays text", func(t *testing.T) {
			_, body := file(t, l.headingSummary)
			wantContains(t, body, "\nRésumé.\n\\# Titre\n\\---\n")
		})
		t.Run("HTML and Obsidian syntax are inert", func(t *testing.T) {
			_, body := file(t, l.inertSyntax)
			wantContains(t, body, "&lt;script>x&lt;/script>", `\[\[Page\]\]`, `voir \#astuce`, `de \$5 à \$10`, `\%\%caché\%\%`, `\=\=surligné\=\=`)
		})
		t.Run("Bold and inline code are kept", func(t *testing.T) {
			_, body := file(t, l.boldAndCode)
			wantContains(t, body, "\n"+boldAndCodeSummary+"\n")
		})
		t.Run("A multi-line list entry stays in its item", func(t *testing.T) {
			_, body := file(t, l.multiLineWarning)
			wantContains(t, body, "\n- Premier avertissement\n  \\- autre\n- Second avertissement\n")
		})
	})

	t.Run("Code blocks are kept exactly", func(t *testing.T) {
		t.Run("Code holding a fence keeps its content", func(t *testing.T) {
			_, body := file(t, l.fencedCode)
			wantContains(t, body, "\n````markdown\n"+codeWithFence+"````\n")
		})
		t.Run("A language with spaces is reduced", func(t *testing.T) {
			_, body := file(t, l.fencedCode)
			wantContains(t, body, "\n```shellzsh\necho ok\n```\n")
		})
	})

	t.Run("Links of a fiche are safe links", func(t *testing.T) {
		t.Run("A place opens in Plans", func(t *testing.T) {
			_, body := file(t, l.place)
			wantContains(t, body, "[Ouvrir dans Plans](https://maps.apple.com/?q=Caf%C3%A9+%28Lyon%29+%26+co)")
		})
		t.Run("A link label cannot close the link", func(t *testing.T) {
			_, body := file(t, l.linkLabel)
			wantContains(t, body, `[JEP \[draft\]](https://openjdk.org/jeps/1%20%28x%29)`)
		})
	})

	t.Run("The user's own text is kept as written", func(t *testing.T) {
		t.Run("Annotations in Markdown are kept", func(t *testing.T) {
			_, body := file(t, l.markdownAnnotations)
			wantContains(t, body, "\n## Annotations\n\n- à tester\n# idée\n")
		})
		t.Run("An open fence in a note does not swallow the file", func(t *testing.T) {
			_, body := file(t, l.openFence)
			wantContains(t, body, "\n## Note de capture\n\nDébut\n```go\nx := 1\n```\n\n## Annotations\n\nAprès\n")
		})
	})
}
