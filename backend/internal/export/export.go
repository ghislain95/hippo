// Package export writes the Markdown export of GET /api/export (E4-10, RG-91, RG-92, ADR-0007):
// a zip archive of every live item of a user, private ones included, one Markdown file per item
// in the folder of its category, with its front matter, capture note and what the fiche made of it,
// fiche as its user reads it, answers to the requests of the note, web supplement, links, what the user
// wrote that has no place in the fiche, annotations and images, readable in Obsidian. The archive is
// written as a stream to the writer it is given: items read by short pages, one image file copied at a
// time, nothing written to disk.
//
// It works in two phases (markdown-export design D1), so that a failure before the first byte
// can still answer an error: Prepare reads the category tree and the first page; Run.Write
// writes the archive, and closes it (its central directory) only on success, so that a failed
// transfer never ends as a complete-looking archive.
//
// It knows neither HTTP, nor the asset directory, nor the AI (depguard rule
// export-knows-no-http): no path leads from an export to the AI (RG-12). It logs ids and counts,
// never a name, a title, a URL or a text.
package export

import (
	"archive/zip"
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"os"
	"path"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// DefaultPageSize is the number of items read per page (design D2).
const DefaultPageSize = 50

// missingImage replaces, in its item's file, an image whose file is gone (design D7).
const missingImage = "Image introuvable sur le serveur."

// Store is what an export reads from the store; every read is filtered by the user (RG-90).
type Store interface {
	Categories(ctx context.Context, userID string) ([]store.Category, error)
	ExportPage(ctx context.Context, userID string, after store.ExportCursor, limit int) (store.ExportPage, error)
	Item(ctx context.Context, userID, id string) (store.Item, error)
}

// Files opens an image file by its path relative to the assets directory, as assetfs.Dir does,
// through os.Root. Its errors name no path.
type Files interface {
	Open(rel string) (*os.File, error)
}

// Config sets an export Service.
type Config struct {
	// Now and Location date the archive (design D11): Paris in production.
	Now      func() time.Time
	Location *time.Location
	// PageSize is the number of items read per page; zero means DefaultPageSize.
	PageSize int
	// Logger receives the warnings of an export (design D15); nil discards them.
	Logger *slog.Logger
	// AfterPage, set by tests only, is called with the ids of each page once it is read and
	// before its items are written, so that a test can delete an item at that instant.
	AfterPage func(itemIDs []string)
}

// Service prepares the exports of the users. It holds no state between exports: two exports may
// run at once (design D13).
type Service struct {
	store Store
	files Files
	cfg   Config
	log   *slog.Logger
}

// NewService returns a Service reading st and files.
func NewService(st Store, files Files, cfg Config) *Service {
	if cfg.PageSize <= 0 {
		cfg.PageSize = DefaultPageSize
	}
	if cfg.Location == nil {
		cfg.Location = time.UTC
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	log := cfg.Logger
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	return &Service{store: st, files: files, cfg: cfg, log: log}
}

// ArchiveName returns the name of an archive made now: hippo-export-<YYYY-MM-DD>.zip, the date
// of now in the service's location (design D11).
func (s *Service) ArchiveName() string { return archiveName(s.cfg.Now().In(s.cfg.Location)) }

func archiveName(day time.Time) string { return "hippo-export-" + day.Format(time.DateOnly) + ".zip" }

// Run is one export prepared for one user: its category tree and its first page are read.
// It is written once.
type Run struct {
	svc    *Service
	userID string
	name   string // the archive's name, decided at Prepare
	tree   *tree
	gone   map[int64]bool // category ids still unknown after the tree was read again
	first  store.ExportPage
}

// Summary counts what an export wrote (design D15).
type Summary struct {
	Items         int   // Markdown files written
	Images        int   // image files written
	SkippedItems  int   // items deleted after their page was read, left out (design D7)
	MissingImages int   // images of live items whose file is gone (design D7)
	Bytes         int64 // bytes written to the writer
}

// Prepare reads the category tree and the first page of the user's export. Its errors come
// before any byte of the archive.
func (s *Service) Prepare(ctx context.Context, userID string) (*Run, error) {
	r := &Run{svc: s, userID: userID, name: s.ArchiveName(), tree: newTree(), gone: map[int64]bool{}}
	categories, err := s.store.Categories(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("prepare export: %w", err)
	}
	r.tree.add(categories)
	if r.first, err = s.store.ExportPage(ctx, userID, store.ExportCursor{}, s.cfg.PageSize); err != nil {
		return nil, fmt.Errorf("prepare export: %w", err)
	}
	return r, nil
}

// ArchiveName returns the name of the archive of this run: the date read at Prepare, so that the
// header and the root folder never straddle midnight.
func (r *Run) ArchiveName() string { return r.name }

// Write writes the whole archive to w, page after page, and closes it on success only (design
// D1, D7): after an error, w has received an archive without its central directory, which no
// reader takes for complete. The caller aborts the transfer then. It stops at the first error,
// a cancelled ctx included.
func (r *Run) Write(ctx context.Context, w io.Writer) (Summary, error) {
	counter := &countingWriter{w: w}
	zw := zip.NewWriter(counter)
	var summary Summary
	root := strings.TrimSuffix(r.name, ".zip") + "/"
	page := r.first
	for {
		if r.svc.cfg.AfterPage != nil {
			ids := make([]string, len(page.Items))
			for i, item := range page.Items {
				ids[i] = item.ID
			}
			r.svc.cfg.AfterPage(ids)
		}
		for _, item := range page.Items {
			if err := ctx.Err(); err != nil {
				return r.done(summary, counter), err
			}
			if err := r.writeItem(ctx, zw, root, item, &summary); err != nil {
				return r.done(summary, counter), err
			}
			// Each item leaves the zip writer's buffer as soon as it is written: the transfer
			// progresses item by item.
			if err := zw.Flush(); err != nil {
				return r.done(summary, counter), fmt.Errorf("write item %s: %w", item.ID, err)
			}
		}
		if page.Next == nil {
			break
		}
		if err := ctx.Err(); err != nil {
			return r.done(summary, counter), err
		}
		var err error
		if page, err = r.svc.store.ExportPage(ctx, r.userID, *page.Next, r.svc.cfg.PageSize); err != nil {
			return r.done(summary, counter), fmt.Errorf("next page: %w", err)
		}
	}
	if err := zw.Close(); err != nil {
		return r.done(summary, counter), fmt.Errorf("close archive: %w", err)
	}
	return r.done(summary, counter), nil
}

func (r *Run) done(summary Summary, counter *countingWriter) Summary {
	summary.Bytes = counter.n
	return summary
}

// openImage is an image of an item, its file open, or missing.
type openImage struct {
	asset   store.Asset
	file    *os.File // nil when missing
	ext     string
	inlined bool // embedded rather than linked
}

// writeItem writes an item (design D7): every image file opened first; an item deleted since its
// page was read is left out; then its Markdown file, then each image copied from its open file.
func (r *Run) writeItem(ctx context.Context, zw *zip.Writer, root string, item store.ExportItem, summary *Summary) error {
	images := make([]openImage, 0, len(item.Assets))
	defer func() {
		for _, image := range images {
			if image.file != nil {
				// Read only: nothing to flush; the copy reported what matters.
				_ = image.file.Close()
			}
		}
	}()
	checked := false
	for _, asset := range item.Assets {
		ext, inlined := imageExtension(asset)
		image := openImage{asset: asset, ext: ext, inlined: inlined}
		file, openErr := r.svc.files.Open(asset.Path)
		switch {
		case openErr == nil:
			image.file = file
		case errors.Is(openErr, fs.ErrNotExist):
			if !checked {
				// Deletion commits first and removes the files after: a missing file of an item
				// that is gone means the item was deleted since its page was read.
				if _, itemErr := r.svc.store.Item(ctx, r.userID, item.ID); errors.Is(itemErr, store.ErrNotFound) {
					summary.SkippedItems++
					return nil
				} else if itemErr != nil {
					return fmt.Errorf("write item %s: %w", item.ID, itemErr)
				}
				checked = true
			}
			r.svc.log.Warn("export image missing", "item_id", item.ID, "asset_id", asset.ID)
			summary.MissingImages++
		default:
			return fmt.Errorf("open image %s: %w", asset.ID, pathless(openErr))
		}
		images = append(images, image)
	}

	dir, categoryPath, err := r.folderOf(ctx, item.CategoryID)
	if err != nil {
		return err
	}
	otherPaths, err := r.otherPaths(ctx, item.SecondaryCategoryIDs)
	if err != nil {
		return err
	}
	name := dir.child(dir.itemFile(item.Title, item.ID))
	body := r.markdown(item, categoryPath, otherPaths, dir.depth, images)
	entry, err := zw.CreateHeader(&zip.FileHeader{Name: root + name, Method: zip.Deflate, Modified: item.UpdatedAt})
	if err != nil {
		return fmt.Errorf("write item %s: %w", item.ID, err)
	}
	if _, err := io.WriteString(entry, body); err != nil {
		return fmt.Errorf("write item %s: %w", item.ID, err)
	}
	summary.Items++

	for _, image := range images {
		if image.file == nil {
			continue
		}
		entry, err := zw.CreateHeader(&zip.FileHeader{
			Name: root + imagesFolder + "/" + image.asset.ID + "." + image.ext, Method: zip.Store, Modified: image.asset.CreatedAt,
		})
		if err != nil {
			return fmt.Errorf("copy image %s: %w", image.asset.ID, err)
		}
		if _, err := io.Copy(entry, contextReader{ctx: ctx, r: image.file}); err != nil {
			return fmt.Errorf("copy image %s: %w", image.asset.ID, pathless(err))
		}
		summary.Images++
	}
	return nil
}

// folderOf returns the folder of an item of the category id and the category's path of names,
// root first: À trier and no path without a category, or for a category gone. A category the
// tree does not hold makes it read again, once per such category (design D2).
func (r *Run) folderOf(ctx context.Context, id *int64) (*folder, []string, error) {
	if id == nil || r.gone[*id] {
		return r.tree.unsorted, []string{}, nil
	}
	if f, ok := r.tree.folder(*id); ok {
		return f, r.tree.categoryPath(*id), nil
	}
	categories, err := r.svc.store.Categories(ctx, r.userID)
	if err != nil {
		return nil, nil, fmt.Errorf("read categories again: %w", err)
	}
	r.tree.add(categories)
	if f, ok := r.tree.folder(*id); ok {
		return f, r.tree.categoryPath(*id), nil
	}
	r.gone[*id] = true
	return r.tree.unsorted, []string{}, nil
}

// otherPaths returns the paths of the other categories ids of an item, in their order, as the app
// shows them: a list of lists would not be read by Obsidian (secondary-categories design D5). A
// category gone is left out, one the tree does not hold being looked for as folderOf does.
func (r *Run) otherPaths(ctx context.Context, ids []int64) ([]string, error) {
	paths := make([]string, 0, len(ids))
	for _, id := range ids {
		_, names, err := r.folderOf(ctx, &id)
		if err != nil {
			return nil, err
		}
		if len(names) > 0 {
			paths = append(paths, strings.Join(names, " › "))
		}
	}
	return paths, nil
}

// markdown writes the item's file (design D5): front matter, title, images, capture note or text,
// what the note adds, fiche, what the note left out, the answers to what it asks, what was found on the web,
// links with other fiches, what the user wrote that has no place in the fiche, annotations.
func (r *Run) markdown(item store.ExportItem, categoryPath, otherPaths []string, depth int, images []openImage) string {
	m := meta{
		Title: item.Title, URL: item.URL, Type: item.TypeName, TypeKey: item.TypeKey, Category: categoryPath,
		OtherCategories: otherPaths, Tags: item.Tags, CapturedAt: item.CreatedAt, AnalyzedAt: item.AnalyzedAt, ID: item.ID, Private: item.IsPrivate,
	}
	title := aiHeading(item.Title)
	if title == "" {
		title = untitledItem
	}
	parts := []string{frontMatter(m), "# " + title}
	up := strings.Repeat("../", depth)
	for _, image := range images {
		target := up + imagesFolder + "/" + image.asset.ID + "." + image.ext
		switch {
		case image.file == nil:
			parts = append(parts, missingImage)
		case image.inlined:
			parts = append(parts, "![Image]("+target+")")
		default:
			parts = append(parts, "[Image ("+strings.ToUpper(image.ext)+")]("+target+")")
		}
	}
	if item.UserNote != nil && strings.TrimSpace(*item.UserNote) != "" {
		label := "## Note de capture"
		if item.Kind == "note" {
			label = "## Note"
		}
		parts = append(parts, label, userText(*item.UserNote))
	}
	if item.NoteAdded != nil {
		parts = append(parts, "Noté par toi : "+aiInline(*item.NoteAdded))
	}
	raw, left := r.versionOfTheUser(item)
	if len(raw) > 0 && string(raw) != "null" {
		written, ok := renderFiche(raw)
		if !ok {
			r.svc.log.Warn("export fiche unreadable", "item_id", item.ID)
		}
		parts = append(parts, written...)
	}
	if item.NoteLeftOut != nil {
		parts = append(parts, "Laissé de côté à ta demande : "+closed(aiInline(*item.NoteLeftOut)))
	}
	parts = append(parts, r.requestParts(item.Requests)...)
	parts = append(parts, r.webParts(item.WebSupplement)...)
	parts = append(parts, linkParts(item.Links)...)
	parts = append(parts, leftParts(left)...)
	if item.Annotations != nil && strings.TrimSpace(*item.Annotations) != "" {
		parts = append(parts, "## Annotations", userText(*item.Annotations))
	}
	return joinParts(parts)
}

// versionOfTheUser returns the fiche of item as its user reads it, each of their words marked as theirs
// (RG-145, RG-164), and what they wrote that has no place in it. Without passages, it is the one of Hippo.
func (r *Run) versionOfTheUser(item store.ExportItem) (json.RawMessage, []fiche.Passage) {
	if len(item.Passages) == 0 {
		return item.FicheJSON, nil
	}
	var at time.Time
	if item.AnalyzedAt != nil {
		at = *item.AnalyzedAt
	}
	shown, err := fiche.ShowMarked(item.FicheJSON, at, item.Passages, fiche.Marks{
		Changed: changedMark, Added: addedMark, Annotated: annotatedMark,
	})
	if err != nil {
		// The error of a decoding may quote the fiche. Nothing is lost: every word of the user is written apart.
		r.svc.log.Warn("export passages without their fiche", "item_id", item.ID)
		return item.FicheJSON, slices.DeleteFunc(slices.Clone(item.Passages), func(p fiche.Passage) bool { return p.Change == fiche.Removed })
	}
	return shown.Fiche, shown.Left
}

// leftParts writes what the user wrote that has no place in the fiche (RG-165), nothing without any: what
// Hippo had written there, on one line, left out when it is empty, then their words, as text.
func leftParts(left []fiche.Passage) []string {
	if len(left) == 0 {
		return nil
	}
	parts := []string{"## Noté par toi"}
	for _, p := range left {
		about := "Ajouté par toi"
		if p.Change != fiche.Added {
			label := "À propos de : "
			if p.Change == fiche.Changed {
				label = "À la place de : "
			}
			if about = aiInline(quantified(p.HippoQuantity, p.HippoText)); about != "" {
				about = label + about
			}
		}
		var text string
		if p.Text != nil {
			text = quantified(p.Quantity, *p.Text)
		}
		parts = append(parts, about, paragraph(text))
	}
	return parts
}

// quantified is the name of an ingredient after its quantity, or text without one.
func quantified(quantity *string, text string) string {
	if quantity == nil || *quantity == "" {
		return text
	}
	return *quantity + " " + text
}

// closed is the line s with its final stop, but after a sign that ends it already, that of a line that was
// cut included.
func closed(s string) string {
	if last, _ := utf8.DecodeLastRuneInString(s); strings.ContainsRune("…?!", last) {
		return s
	}
	return s + "."
}

// webParts writes what the AI found on the web about an item (RG-143, web-supplement design D14), nothing
// without any: the words that say the AI searched and wrote it, with the date (RG-145), then its sentences.
func (r *Run) webParts(found *store.WebSupplement) []string {
	if found == nil {
		return nil
	}
	parts := []string{
		"## Trouvé sur le web",
		"Recherché et écrit par l'IA le " + r.day(found.SearchedAt),
	}
	return append(parts, sentenceParts(found.Sentences)...)
}

// day is the day of at for the user, « 22 décembre 2026 ».
func (r *Run) day(at time.Time) string { return capture.FrenchDay(at.In(r.svc.cfg.Location)) }

// sentenceParts writes sentences found on the web, each as text, and under it its sites, each a link to its
// page.
func sentenceParts(sentences []store.WebSentence) []string {
	parts := make([]string, 0, 2*len(sentences))
	for _, sentence := range sentences {
		sites := make([]string, len(sentence.Sources))
		for i, page := range sentence.Sources {
			sites[i] = link(page.Site, page.URL)
		}
		parts = append(parts, aiLine(sentence.Text), strings.Join(sites, ", "))
	}
	return parts
}

// requestParts writes the answers to what the capture note asks (RG-158, capture-note design D22), nothing
// for a request without answer: what this answer answers, the words that say the AI wrote it, with the date
// (RG-145), then the sentences found, or a table for each fiche compared.
func (r *Run) requestParts(requests []store.NoteRequest) []string {
	var parts []string
	for _, request := range requests {
		answer := request.Answer
		switch {
		case answer == nil:
			continue
		case request.Kind == store.RequestCompare:
			parts = append(parts, "## Comparé à ta demande", aiLine(answer.Asked), "Écrit par l'IA d'après tes fiches, le "+r.day(answer.AnsweredAt))
			for _, fiche := range answer.Compared {
				parts = append(parts, comparedTable(fiche))
			}
		default:
			parts = append(parts, "## Cherché à ta demande", aiLine(answer.Asked), "Recherché et écrit par l'IA le "+r.day(answer.AnsweredAt))
			parts = append(parts, sentenceParts(answer.Sentences)...)
		}
	}
	return parts
}

// comparedTable writes what the item and another fiche say of the same points, a row each. The title of the
// other one is no link, as in linkParts.
func comparedTable(fiche store.FicheRows) string {
	const unsaid = "Ne le dit pas"
	rows := []string{tableRow("", "Ici", cmp.Or(tableCell(fiche.Title), untitledItem)), tableRow("---", "---", "---")}
	for _, row := range fiche.Rows {
		rows = append(rows, tableRow(tableCell(row.Aspect), cmp.Or(tableCell(row.Here), unsaid), cmp.Or(tableCell(row.Other), unsaid)))
	}
	return strings.Join(rows, "\n")
}

func tableRow(cells ...string) string { return "| " + strings.Join(cells, " | ") + " |" }

// linkParts writes the links of an item with other fiches (RG-144, related-items design D12), nothing
// without any: the words that say the AI wrote them (RG-145), then the sentence of each and the title of
// the other item, as text. That title is no link: the name of its file depends on the rest of the archive.
func linkParts(links []store.ExportLink) []string {
	if len(links) == 0 {
		return nil
	}
	written := "Lien trouvé et phrase écrite par l'IA"
	if len(links) > 1 {
		written = "Liens trouvés et phrases écrites par l'IA"
	}
	parts := []string{"## Dans tes autres fiches", written}
	for _, link := range links {
		relation := "Complétée par"
		if link.Relation == store.Completes {
			relation = "Complète"
		}
		title := aiInline(link.Title)
		if title == "" {
			title = untitledItem
		}
		parts = append(parts, aiLine(link.Adds), relation+" « "+title+" »")
	}
	return parts
}

// imageExtension returns the extension of an image's entry, from its type (design D7), and
// whether it is embedded: JPEG, PNG and WebP are; HEIC, which Obsidian may not show, is linked
// (T1). An unknown type keeps the extension of its file and is linked.
func imageExtension(asset store.Asset) (string, bool) {
	switch asset.MimeType {
	case "image/jpeg":
		return "jpg", true
	case "image/png":
		return "png", true
	case "image/webp":
		return "webp", true
	case "image/heic":
		return "heic", false
	}
	ext := strings.TrimPrefix(path.Ext(asset.Path), ".")
	if ext == "" || strings.ContainsAny(ext, "/\\") {
		ext = "bin"
	}
	return ext, false
}

// countingWriter counts the bytes written through it.
type countingWriter struct {
	w io.Writer
	n int64
}

func (c *countingWriter) Write(p []byte) (int, error) {
	n, err := c.w.Write(p)
	c.n += int64(n)
	return n, err
}

// contextReader stops a copy once ctx is done: a client gone reads no further image.
type contextReader struct {
	ctx context.Context // bounds one io.Copy, never kept beyond it
	r   io.Reader
}

func (c contextReader) Read(p []byte) (int, error) {
	if err := c.ctx.Err(); err != nil {
		return 0, err
	}
	return c.r.Read(p)
}

// pathless drops the path of an *fs.PathError, so that no error of an export names a file.
func pathless(err error) error {
	var pathErr *fs.PathError
	if errors.As(err, &pathErr) {
		return fmt.Errorf("%s: %w", pathErr.Op, pathErr.Err)
	}
	return err
}
