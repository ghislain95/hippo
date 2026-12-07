package export_test

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/export"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// paris is Paris in winter: the tests run in December.
var paris = time.FixedZone("Paris", 3600)

// clock is a settable clock shared by the store and the service.
type clock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *clock) advance() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(time.Minute)
}

// rootFiles opens the files of the assets directory through os.Root, as assetfs.Dir does.
type rootFiles struct{ root *os.Root }

func (f rootFiles) Open(rel string) (*os.File, error) { return f.root.Open(filepath.FromSlash(rel)) }

// lockedBuffer collects the service's logs.
type lockedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *lockedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *lockedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

type env struct {
	st     *store.Store
	path   string
	assets string
	clock  *clock
	user   string
	logs   *lockedBuffer
	config export.Config
}

func newEnv(t *testing.T) *env {
	t.Helper()
	c := &clock{now: time.Date(2026, 12, 6, 23, 30, 0, 0, time.UTC)}
	st, path := storetest.OpenWithClock(t, c.Now)
	user, err := st.CreateUser(context.Background(), "owner", "hash-owner")
	if err != nil {
		t.Fatalf("CreateUser: %v", err)
	}
	logs := &lockedBuffer{}
	return &env{
		st: st, path: path, assets: t.TempDir(), clock: c, user: user, logs: logs,
		config: export.Config{
			Now: c.Now, Location: paris, PageSize: 2,
			Logger: slog.New(slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug})),
		},
	}
}

func (e *env) service(t *testing.T) *export.Service {
	t.Helper()
	root, err := os.OpenRoot(e.assets)
	if err != nil {
		t.Fatalf("open assets: %v", err)
	}
	t.Cleanup(func() { _ = root.Close() })
	return export.NewService(e.st, rootFiles{root}, e.config)
}

func (e *env) link(t *testing.T, url, title string) string {
	t.Helper()
	e.clock.advance()
	item, _, err := e.st.CaptureItem(context.Background(), e.user,
		store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: title, URL: &url, NormalizedURL: &url}, nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	return item.ID
}

func (e *env) note(t *testing.T, text string) string {
	t.Helper()
	e.clock.advance()
	item, _, err := e.st.CaptureItem(context.Background(), e.user,
		store.NewItem{Kind: "note", Source: "share", Status: "queued", Title: text, UserNote: &text}, nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	return item.ID
}

// image captures an image item whose file holds data, and returns the item.
func (e *env) image(t *testing.T, mime, ext string, data []byte, userNote *string) store.Item {
	t.Helper()
	e.clock.advance()
	id, err := e.st.NewID()
	if err != nil {
		t.Fatalf("NewID: %v", err)
	}
	rel := e.user + "/" + id + "." + ext
	if err := os.MkdirAll(filepath.Join(e.assets, e.user), 0o750); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(e.assets, filepath.FromSlash(rel)), data, 0o640); err != nil {
		t.Fatalf("write image: %v", err)
	}
	item, _, err := e.st.CaptureItem(context.Background(), e.user, store.NewItem{
		Kind: "image", Source: "share", Status: "queued", Title: "Image", UserNote: userNote,
		Asset: &store.NewAsset{ID: id, Path: rel, MimeType: mime, SizeBytes: int64(len(data))},
	}, nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	return item
}

func (e *env) category(t *testing.T, name string, parent *int64) int64 {
	t.Helper()
	return storetest.AddCategory(t, e.path, e.user, storetest.NewCategory{Name: name, ParentID: parent, Status: "active"})
}

// archive is a written archive, read back.
type archive struct {
	raw     []byte
	summary export.Summary
	files   map[string]*zip.File
}

func (a archive) read(t *testing.T, name string) string {
	t.Helper()
	f, ok := a.files[name]
	if !ok {
		t.Fatalf("no entry %q in %v", name, a.names())
	}
	r, err := f.Open()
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

func (a archive) names() []string {
	names := make([]string, 0, len(a.files))
	for name := range a.files {
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}

func (a archive) markdown() []string {
	var names []string
	for _, name := range a.names() {
		if strings.HasSuffix(name, ".md") {
			names = append(names, name)
		}
	}
	return names
}

func (e *env) export(t *testing.T, svc *export.Service) archive {
	t.Helper()
	run, err := svc.Prepare(context.Background(), e.user)
	if err != nil {
		t.Fatalf("Prepare: %v", err)
	}
	var buf bytes.Buffer
	summary, err := run.Write(context.Background(), &buf)
	if err != nil {
		t.Fatalf("Write: %v", err)
	}
	if summary.Bytes != int64(buf.Len()) {
		t.Errorf("summary bytes %d, want %d", summary.Bytes, buf.Len())
	}
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatalf("the archive does not open: %v", err)
	}
	a := archive{raw: buf.Bytes(), summary: summary, files: map[string]*zip.File{}}
	for _, f := range zr.File {
		a.files[f.Name] = f
	}
	return a
}

const root = "hippo-export-2026-12-07/"

func TestService(t *testing.T) {
	t.Run("the archive holds one Markdown file per live item, under the root folder named after the Paris date", func(t *testing.T) {
		e := newEnv(t)
		e.link(t, "https://example.com/a", "Un lien")
		e.note(t, "Une note")
		e.image(t, "image/png", "png", []byte("png bytes"), nil)
		gone := e.link(t, "https://example.com/b", "Supprimé")
		if _, err := e.st.DeleteItem(context.Background(), e.user, gone); err != nil {
			t.Fatalf("DeleteItem: %v", err)
		}
		svc := e.service(t)
		if got := svc.ArchiveName(); got != "hippo-export-2026-12-07.zip" {
			t.Errorf("ArchiveName = %q", got)
		}
		a := e.export(t, svc)
		want := []string{root + "À trier/Image.md", root + "À trier/Un lien.md", root + "À trier/Une note.md"}
		if got := a.markdown(); !slices.Equal(got, want) {
			t.Errorf("markdown files = %v, want %v", got, want)
		}
		for _, name := range a.names() {
			if !strings.HasPrefix(name, root) {
				t.Errorf("entry %q outside the root folder", name)
			}
		}
		if s := a.summary; s.Items != 3 || s.Images != 1 || s.SkippedItems != 0 || s.MissingImages != 0 {
			t.Errorf("summary = %+v", s)
		}
	})

	t.Run("a user without items gets an empty archive", func(t *testing.T) {
		e := newEnv(t)
		a := e.export(t, e.service(t))
		if len(a.files) != 0 || a.summary.Items != 0 {
			t.Errorf("entries %v, summary %+v, want none", a.names(), a.summary)
		}
	})

	t.Run("an item's file follows a fixed order", func(t *testing.T) {
		e := newEnv(t)
		item := e.image(t, "image/jpeg", "jpg", []byte("jpeg bytes"), ptr("Ma note\n```go\nx := 1"))
		java := e.category(t, "Java", nil)
		spring := e.category(t, "Spring", &java)
		storetest.SetItemCategory(t, e.path, e.user, item.ID, &spring)
		analyzed := time.Date(2026, 12, 2, 2, 10, 0, 0, time.UTC)
		storetest.SetAnalysisState(t, e.path, e.user, item.ID, "analyzed", &analyzed, 0)
		storetest.SetItemType(t, e.path, e.user, item.ID, "note")
		storetest.SetTitle(t, e.path, e.user, item.ID, "Une idée : # tag")
		storetest.SetFicheJSON(t, e.path, e.user, item.ID, `{"template":"note","idea":"L'idée.","key_points":[],"leads":[]}`)
		storetest.SetAnnotations(t, e.path, e.user, item.ID, ptr("- à tester\n# idée"))
		tag := storetest.AddTag(t, e.path, e.user, "idees")
		storetest.AttachTag(t, e.path, e.user, item.ID, tag)

		a := e.export(t, e.service(t))
		got := a.read(t, root+"Java/Spring/Une idée - - tag.md")
		asset := item.Assets[0].ID
		want := "---\n" +
			"title: \"Une idée : # tag\"\n" +
			"type: \"Note perso\"\n" +
			"type_key: \"note\"\n" +
			"category:\n  - \"Java\"\n  - \"Spring\"\n" +
			"tags:\n  - \"idees\"\n" +
			"captured_at: " + item.CreatedAt.UTC().Format("2006-01-02T15:04:05Z") + "\n" +
			"analyzed_at: 2026-12-02T02:10:00Z\n" +
			"id: " + item.ID + "\n" +
			"private: false\n" +
			"---\n\n" +
			"# Une idée : # tag\n\n" +
			"![Image](../../images/" + asset + ".jpg)\n\n" +
			"## Note de capture\n\nMa note\n```go\nx := 1\n```\n\n" +
			"## L'idée\n\nL'idée.\n\n" +
			"## Annotations\n\n- à tester\n# idée\n"
		if got != want {
			t.Errorf("file =\n%s\nwant\n%s", got, want)
		}
		if data := a.read(t, root+"images/"+asset+".jpg"); data != "jpeg bytes" {
			t.Errorf("image entry = %q, want the file's bytes", data)
		}
	})

	t.Run("a note's text is under Note, and an item without fiche has no body", func(t *testing.T) {
		e := newEnv(t)
		e.note(t, "Penser à **tout**")
		got := e.export(t, e.service(t)).read(t, root+"À trier/Penser à --tout--.md")
		if !strings.HasSuffix(got, "---\n\n# Penser à **tout**\n\n## Note\n\nPenser à **tout**\n") {
			t.Errorf("file =\n%s", got)
		}
	})

	t.Run("a private image without category is in À trier, embedded from one level down", func(t *testing.T) {
		e := newEnv(t)
		item := e.image(t, "image/png", "png", []byte("png"), ptr("privée"))
		if _, err := e.st.SetPrivate(context.Background(), e.user, item.ID, true); err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}
		got := e.export(t, e.service(t)).read(t, root+"À trier/Image.md")
		for _, want := range []string{"private: true\n", "![Image](../images/" + item.Assets[0].ID + ".png)", "## Note de capture\n\nprivée\n"} {
			if !strings.Contains(got, want) {
				t.Errorf("file lacks %q:\n%s", want, got)
			}
		}
	})

	t.Run("a HEIC image is linked, not embedded", func(t *testing.T) {
		e := newEnv(t)
		item := e.image(t, "image/heic", "heic", []byte("heic bytes"), nil)
		a := e.export(t, e.service(t))
		asset := item.Assets[0].ID
		got := a.read(t, root+"À trier/Image.md")
		if !strings.Contains(got, "\n[Image (HEIC)](../images/"+asset+".heic)\n") || strings.Contains(got, "![") {
			t.Errorf("file =\n%s", got)
		}
		if data := a.read(t, root+"images/"+asset+".heic"); data != "heic bytes" {
			t.Errorf("image entry = %q", data)
		}
	})

	t.Run("Markdown files are deflated and images stored, dated by the item and the image", func(t *testing.T) {
		e := newEnv(t)
		item := e.image(t, "image/webp", "webp", []byte("webp"), nil)
		a := e.export(t, e.service(t))
		md, img := a.files[root+"À trier/Image.md"], a.files[root+"images/"+item.Assets[0].ID+".webp"]
		if md == nil || img == nil {
			t.Fatalf("entries %v", a.names())
		}
		if md.Method != zip.Deflate || img.Method != zip.Store {
			t.Errorf("methods %d and %d, want Deflate and Store", md.Method, img.Method)
		}
		if !md.Modified.Equal(item.UpdatedAt) || !img.Modified.Equal(item.Assets[0].CreatedAt) {
			t.Errorf("modified %v and %v, want %v and %v", md.Modified, img.Modified, item.UpdatedAt, item.Assets[0].CreatedAt)
		}
	})

	t.Run("an item whose category is gone is in À trier, a category created during the export gets its folder", func(t *testing.T) {
		e := newEnv(t)
		gone := e.category(t, "Disparue", nil)
		first := e.link(t, "https://example.com/1", "Premier")
		storetest.SetItemCategory(t, e.path, e.user, first, &gone)
		storetest.DeleteCategory(t, e.path, e.user, gone)
		e.link(t, "https://example.com/2", "Deuxième")
		late := e.link(t, "https://example.com/3", "Troisième")
		svc := e.service(t)
		run, err := svc.Prepare(context.Background(), e.user)
		if err != nil {
			t.Fatalf("Prepare: %v", err)
		}
		created := e.category(t, "Nouvelle", nil)
		storetest.SetItemCategory(t, e.path, e.user, late, &created)
		var buf bytes.Buffer
		if _, err := run.Write(context.Background(), &buf); err != nil {
			t.Fatalf("Write: %v", err)
		}
		zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
		if err != nil {
			t.Fatalf("archive: %v", err)
		}
		var names []string
		for _, f := range zr.File {
			names = append(names, f.Name)
		}
		for _, want := range []string{root + "À trier/Premier.md", root + "À trier/Deuxième.md", root + "Nouvelle/Troisième.md"} {
			if !slices.Contains(names, want) {
				t.Errorf("no %q in %v", want, names)
			}
		}
	})

	t.Run("an item deleted during the export is left out", func(t *testing.T) {
		e := newEnv(t)
		first := e.link(t, "https://example.com/1", "Premier")
		image := e.image(t, "image/png", "png", []byte("png"), nil)
		e.link(t, "https://example.com/3", "Troisième")
		later := e.link(t, "https://example.com/4", "Quatrième")
		pages := 0
		e.config.AfterPage = func(ids []string) {
			pages++
			if pages != 1 {
				return
			}
			if !slices.Equal(ids, []string{first, image.ID}) {
				t.Errorf("first page %v", ids)
			}
			// The image item of this page, already read, and an item of the next page.
			for _, id := range []string{image.ID, later} {
				deleted, err := e.st.DeleteItem(context.Background(), e.user, id)
				if err != nil {
					t.Fatalf("DeleteItem: %v", err)
				}
				for _, asset := range deleted.Assets {
					if err := os.Remove(filepath.Join(e.assets, filepath.FromSlash(asset.Path))); err != nil {
						t.Fatalf("remove image: %v", err)
					}
				}
			}
		}
		a := e.export(t, e.service(t))
		want := []string{root + "À trier/Premier.md", root + "À trier/Troisième.md"}
		if got := a.names(); !slices.Equal(got, want) {
			t.Errorf("entries = %v, want %v", got, want)
		}
		if s := a.summary; s.Items != 2 || s.SkippedItems != 1 || s.Images != 0 || s.MissingImages != 0 {
			t.Errorf("summary = %+v", s)
		}
	})

	t.Run("a link deleted after its page is read is exported as read", func(t *testing.T) {
		e := newEnv(t)
		id := e.link(t, "https://example.com/1", "Premier")
		e.config.AfterPage = func([]string) {
			if _, err := e.st.DeleteItem(context.Background(), e.user, id); err != nil {
				t.Errorf("DeleteItem: %v", err)
			}
		}
		a := e.export(t, e.service(t))
		if got := a.read(t, root+"À trier/Premier.md"); !strings.Contains(got, "id: "+id+"\n") {
			t.Errorf("file =\n%s", got)
		}
		if a.summary.Items != 1 || a.summary.SkippedItems != 0 {
			t.Errorf("summary = %+v", a.summary)
		}
	})

	t.Run("a live item's missing image does not stop the export", func(t *testing.T) {
		e := newEnv(t)
		item := e.image(t, "image/png", "png", []byte("png"), nil)
		asset := item.Assets[0]
		if err := os.Remove(filepath.Join(e.assets, filepath.FromSlash(asset.Path))); err != nil {
			t.Fatalf("remove image: %v", err)
		}
		a := e.export(t, e.service(t))
		got := a.read(t, root+"À trier/Image.md")
		if !strings.Contains(got, "\n# Image\n\nImage introuvable sur le serveur.\n") {
			t.Errorf("file =\n%s", got)
		}
		if len(a.files) != 1 || a.summary.MissingImages != 1 || a.summary.Images != 0 {
			t.Errorf("entries %v, summary %+v", a.names(), a.summary)
		}
		logs := e.logs.String()
		if !strings.Contains(logs, `"msg":"export image missing"`) || !strings.Contains(logs, item.ID) ||
			!strings.Contains(logs, asset.ID) || !strings.Contains(logs, `"level":"WARN"`) {
			t.Errorf("logs = %s", logs)
		}
	})

	t.Run("an unreadable image aborts the export, the archive left without its directory", func(t *testing.T) {
		e := newEnv(t)
		e.link(t, "https://example.com/1", "Premier")
		item := e.image(t, "image/png", "png", []byte("png"), nil)
		file := filepath.Join(e.assets, filepath.FromSlash(item.Assets[0].Path))
		if err := os.Remove(file); err != nil {
			t.Fatalf("remove image: %v", err)
		}
		if err := os.Mkdir(file, 0o750); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
		run, err := e.service(t).Prepare(context.Background(), e.user)
		if err != nil {
			t.Fatalf("Prepare: %v", err)
		}
		var buf bytes.Buffer
		if _, err := run.Write(context.Background(), &buf); err == nil {
			t.Fatal("Write succeeded on an unreadable image")
		} else if !strings.Contains(err.Error(), item.Assets[0].ID) || strings.Contains(err.Error(), e.assets) {
			t.Errorf("error %q, want the image id and no path", err)
		}
		if buf.Len() == 0 {
			t.Fatal("nothing written before the failure")
		}
		if _, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len())); err == nil {
			t.Error("the bytes written open as a zip archive")
		}
	})

	t.Run("a fiche of unknown template is written as JSON with a warning", func(t *testing.T) {
		e := newEnv(t)
		id := e.link(t, "https://example.com/1", "Lien")
		storetest.SetFicheJSON(t, e.path, e.user, id, `{"template":"event","when":"marker"}`)
		got := e.export(t, e.service(t)).read(t, root+"À trier/Lien.md")
		if !strings.Contains(got, "\n```json\n{\n  \"template\": \"event\",\n  \"when\": \"marker\"\n}\n```\n") {
			t.Errorf("file =\n%s", got)
		}
		logs := e.logs.String()
		if !strings.Contains(logs, `"msg":"export fiche unreadable"`) || !strings.Contains(logs, id) || strings.Contains(logs, "marker") {
			t.Errorf("logs = %s", logs)
		}
	})

	t.Run("the export logs no item content", func(t *testing.T) {
		e := newEnv(t)
		category := e.category(t, "marker cat", nil)
		id := e.link(t, "https://example.com/marker", "marker title")
		storetest.SetItemCategory(t, e.path, e.user, id, &category)
		storetest.SetAnnotations(t, e.path, e.user, id, ptr("marker notes"))
		item := e.image(t, "image/png", "png", []byte("png"), ptr("marker"))
		if err := os.Remove(filepath.Join(e.assets, filepath.FromSlash(item.Assets[0].Path))); err != nil {
			t.Fatalf("remove image: %v", err)
		}
		e.export(t, e.service(t))
		if logs := e.logs.String(); strings.Contains(logs, "marker") {
			t.Errorf("logs hold item content: %s", logs)
		}
	})

	t.Run("a cancelled context stops the export", func(t *testing.T) {
		e := newEnv(t)
		e.link(t, "https://example.com/1", "Premier")
		run, err := e.service(t).Prepare(context.Background(), e.user)
		if err != nil {
			t.Fatalf("Prepare: %v", err)
		}
		ctx, cancel := context.WithCancel(context.Background())
		cancel()
		if _, err := run.Write(ctx, io.Discard); !errors.Is(err, context.Canceled) {
			t.Errorf("Write = %v, want context.Canceled", err)
		}
	})

	t.Run("a failure to write aborts the export", func(t *testing.T) {
		e := newEnv(t)
		e.link(t, "https://example.com/1", "Premier")
		run, err := e.service(t).Prepare(context.Background(), e.user)
		if err != nil {
			t.Fatalf("Prepare: %v", err)
		}
		broken := errors.New("broken pipe")
		if _, err := run.Write(context.Background(), failingWriter{broken}); !errors.Is(err, broken) {
			t.Errorf("Write = %v, want the writer's error", err)
		}
	})

	t.Run("Prepare fails on a database it cannot read", func(t *testing.T) {
		e := newEnv(t)
		svc := e.service(t)
		if err := e.st.Close(); err != nil {
			t.Fatalf("Close: %v", err)
		}
		if _, err := svc.Prepare(context.Background(), e.user); err == nil {
			t.Error("Prepare succeeded on a closed database")
		}
	})

	t.Run("names are unique per folder in capture order", func(t *testing.T) {
		e := newEnv(t)
		first := e.link(t, "https://example.com/1", "Go")
		second := e.link(t, "https://example.com/2", "GO")
		e.link(t, "https://example.com/3", "..")
		e.link(t, "https://example.com/4", "...")
		a := e.export(t, e.service(t))
		want := []string{
			root + "À trier/GO (" + second[len(second)-6:] + ").md", root + "À trier/Go.md",
			root + "À trier/Sans titre (" + a.idOf(t, "...")[20:] + ").md", root + "À trier/Sans titre.md",
		}
		slices.Sort(want)
		if got := a.markdown(); !slices.Equal(got, want) {
			t.Errorf("files = %v, want %v", got, want)
		}
		if !strings.Contains(a.read(t, root+"À trier/Go.md"), "id: "+first+"\n") {
			t.Error("the earliest item does not keep the name")
		}
	})
}

// idOf returns the id of the item titled title, read in the front matters.
func (a archive) idOf(t *testing.T, title string) string {
	t.Helper()
	for _, name := range a.markdown() {
		body := a.read(t, name)
		if strings.Contains(body, "title: \""+title+"\"\n") {
			_, rest, _ := strings.Cut(body, "\nid: ")
			id, _, _ := strings.Cut(rest, "\n")
			return id
		}
	}
	t.Fatalf("no item titled %q", title)
	return ""
}

type failingWriter struct{ err error }

func (w failingWriter) Write([]byte) (int, error) { return 0, w.err }

func ptr[T any](v T) *T { return &v }
