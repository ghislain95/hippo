package analysis

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Labels of the extraction line of the <element> block (docs/prompt/system-prompt.md).
var extractionLabels = map[string]string{
	"full":     "complète",
	"fallback": "repli sur les métadonnées",
	"none":     "aucune",
}

// noExtraction is the extraction label of a note and of an image.
const noExtraction = "aucune"

// noNote is what the message says of the capture note of an item that has none.
const noNote = "aucune"

// sharedPreview is the line of a link that holds its shared preview (RG-154): the picture may show « 0
// commentaires » for a post that has some, and cuts its text without a sign. It gives facts, not orders: the
// prompt lets three lines only of <element> command. It is written before the picture is copied, so also for
// one that cannot be.
const sharedPreview = "l'image jointe est l'aperçu fait par l'iPhone. " +
	"Le nombre de commentaires qu'elle affiche n'est pas fiable : il ne dit rien de la publication, pas même qu'elle est sans réponse. " +
	"Elle coupe un texte sans le signaler : un texte arrêté en cours de phrase est incomplet."

// elementText returns the text block of the user message of item (design.md D5): the <element>
// block, its lines in the order of the prompt contract, absent fields left out; then, for a
// link with content or for a note, the <contenu> block; then, for a reel whose voice was read, its
// <transcription> (RG-106); then, for a reel whose screen was read, what is written on it in
// <ecran_ecrit> and what it shows in <ecran_montre> (RG-107), each only when it holds a text. src are
// the texts of a link, each nil when it has none; they are not read for a note nor an image. The shared
// preview of a link follows the text block (RG-154).
//
//   - link: forme, url (without its user info), site, titre_original (unless it is still one that
//     Hippo took from the address, RG-26, RG-154), extraction, contenu_tronqué, aperçu_de_partage when
//     it holds its shared preview, then the choices of the user and note_de_capture;
//   - note: forme, extraction "aucune", the choices of the user, note_de_capture, which it never has; the
//     note text is the content;
//   - image: forme, extraction "aucune", the choices of the user, note_de_capture; its image
//     follows the text block.
//
// The choices of the user are type_choisi, the key of the type, and catégorie_choisie, the id of
// the main category, each only when they corrected it by hand (RG-60).
//
// The site and the title are written on one line, so that a page cannot write a line of its own. Every
// value and every block is neutralised, so that it cannot write a tag of the message nor a choice of the user
// either (capture-note design D5), but the note de capture: it commands, so it stays as written, last of the
// block. Without one, that line says so: no other text can then pass for it.
func elementText(item store.AnalysisQueueItem, src store.ItemSources) (string, error) {
	var b strings.Builder
	asWritten := func(key, value string) {
		b.WriteString(key)
		b.WriteString(": ")
		b.WriteString(value)
		b.WriteByte('\n')
	}
	line := func(key, value string) { asWritten(key, neutralised(value)) }
	chosen := func() {
		if item.ChosenType != nil {
			line("type_choisi", *item.ChosenType)
		}
		if item.ChosenCategoryID != nil {
			line("catégorie_choisie", strconv.FormatInt(*item.ChosenCategoryID, 10))
		}
	}
	captureNote := func(note *string) {
		if note == nil || *note == "" {
			asWritten("note_de_capture", noNote)
			return
		}
		asWritten("note_de_capture", *note)
	}
	var body, spoken, written, shown *string
	b.WriteString("<element>\n")
	switch item.Kind {
	case capture.KindLink:
		line("forme", capture.KindLink)
		if item.URL != nil {
			if clean, ok := withoutUserInfo(*item.URL); ok {
				line("url", clean)
			}
		}
		if item.SiteName != nil && strings.TrimSpace(*item.SiteName) != "" {
			line("site", oneLine.Replace(*item.SiteName))
		}
		if originalTitle(item) {
			line("titre_original", oneLine.Replace(item.Title))
		}
		if item.ExtractionMode != nil {
			if label, ok := extractionLabels[*item.ExtractionMode]; ok {
				line("extraction", label)
			}
		}
		line("contenu_tronqué", map[bool]string{true: "oui", false: "non"}[item.ContentTruncated])
		if len(item.Assets) > 0 {
			line("aperçu_de_partage", sharedPreview)
		}
		chosen()
		captureNote(item.UserNote)
		body, spoken, written, shown = src.Content, src.Transcript, src.ScreenText, src.ScreenShown
	case capture.KindNote:
		line("forme", capture.KindNote)
		line("extraction", noExtraction)
		chosen()
		captureNote(nil)
		body = item.UserNote
	case capture.KindImage:
		line("forme", capture.KindImage)
		line("extraction", noExtraction)
		chosen()
		captureNote(item.UserNote)
	default:
		// Fail closed: a form the prompt does not describe is not sent.
		return "", fmt.Errorf("item message: unknown kind %q", item.Kind)
	}
	b.WriteString("</element>")
	for _, block := range []struct {
		tag  string
		text *string
	}{{"contenu", body}, {"transcription", spoken}, {"ecran_ecrit", written}, {"ecran_montre", shown}} {
		if block.text != nil && *block.text != "" {
			b.WriteString("\n<" + block.tag + ">\n" + neutralised(*block.text) + "\n</" + block.tag + ">")
		}
	}
	return b.String(), nil
}

// completionText returns the text of the message of a second pass on item (docs/prompt/
// system-prompt.md, « Message utilisateur : la seconde passe »): the blocks of elementText,
// then <fiche_actuelle>, the stored values of the item, with what its capture note left out when there is
// some (RG-155), and <passages_manquants>, one line per passage. Like the content, the title, the fiche
// and the passages are neutralised: the stored fiche holds the tags of its source.
func completionText(item store.CompletionItem, passages []string) (string, error) {
	if source, ok := sourceOf(item.AnalysisQueueItem, item.Sources()); !ok || !source.HasText() || len(passages) == 0 {
		return "", errors.New("item message: a second pass needs a link or a note, its text and a missing passage")
	}
	text, err := elementText(item.AnalysisQueueItem, item.Sources())
	if err != nil {
		return "", err
	}
	var b strings.Builder
	b.WriteString(text)
	b.WriteString("\n<fiche_actuelle>\ntype: " + item.TypeKey + "\n")
	if item.CategoryID != nil {
		b.WriteString("catégorie: " + strconv.FormatInt(*item.CategoryID, 10) + "\n")
	}
	if len(item.Tags) >= minTags { // the schema asks for as many
		b.WriteString("tags: " + strings.Join(item.Tags, ", ") + "\n")
	}
	b.WriteString("titre: " + neutralised(oneLine.Replace(item.Title)) + "\n")
	if item.NoteLeftOut != nil {
		b.WriteString("laissé_de_côté: " + neutralised(oneLine.Replace(*item.NoteLeftOut)) + "\n")
	}
	b.WriteString("fiche: " + neutralised(string(item.FicheJSON)))
	b.WriteString("\n</fiche_actuelle>\n<passages_manquants>\n")
	for _, passage := range passages {
		b.WriteString("- " + strings.TrimSpace(neutralised(oneLine.Replace(passage))) + "\n")
	}
	b.WriteString("</passages_manquants>")
	return b.String(), nil
}

// originalTitle tells whether the title of a link is worth sending: not empty, and no longer one
// that its captured address gave, which url and site already say (RG-26, RG-154).
func originalTitle(item store.AnalysisQueueItem) bool {
	if strings.TrimSpace(item.Title) == "" {
		return false
	}
	return item.URL == nil || !capture.IsProvisionalTitle(*item.URL, item.Title)
}

// withoutUserInfo returns the captured URL rawURL without its user info (user:password@), as
// the extraction does before its request. Only that segment is cut from the string: the rest is
// sent byte for byte as captured, never re-serialised nor normalised. ok is false when rawURL
// does not parse, or when the user info cannot be cut cleanly: the URL is then not sent at all.
func withoutUserInfo(rawURL string) (string, bool) {
	u, err := url.Parse(rawURL)
	if err != nil {
		return "", false
	}
	if u.User == nil {
		return rawURL, true
	}
	// As url.Parse reads it: the authority follows "//" and ends at the first "/", "?" or "#";
	// the user info ends at its last "@".
	slashes := strings.Index(rawURL, "//")
	if slashes < 0 {
		return "", false
	}
	start := slashes + 2
	end := len(rawURL)
	if i := strings.IndexAny(rawURL[start:], "/?#"); i >= 0 {
		end = start + i
	}
	at := strings.LastIndex(rawURL[start:end], "@")
	if at < 0 {
		return "", false
	}
	clean := rawURL[:start] + rawURL[start+at+1:]
	if parsed, err := url.Parse(clean); err != nil || parsed.User != nil {
		return "", false // fail closed: never send what may still hold credentials
	}
	return clean, true
}
