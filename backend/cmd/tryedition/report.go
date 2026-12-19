package main

import (
	"cmp"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// maxListed is the longest list of titles of the report.
const maxListed = 60

// link finds the address of an article the AI was sent: a request has none.
type link struct{ media, title string }

// report is the Markdown file Ghislain reads, in French (design D14). It is written whole again after
// each step, in one move: a run that stops anywhere leaves a file that reads well.
type report struct {
	path     string // "" in a dry run: nothing is written
	started  time.Time
	versions string // of the two prompts
	trap     trap
	// spent is what every run has spent so far, this one included, and before what they had when it
	// started.
	spent  func() float64
	before float64
	// stop ends the run when the report cannot be written any more: what is paid would be lost.
	stop     func(error)
	mornings []*morning
	media    map[string]string // of each source, by key
	topics   map[string]string // the name of each followed topic, by key
	links    map[link]string
	// dismissedTitles are the shown titles of the events the run dismissed, by edition_stories.id.
	dismissedTitles map[int64]string
	ended           string // how the run ended, "" while it lasts
}

// create makes the file of the report in folder, which may not exist yet.
func (r *report) create(folder string) error {
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return fmt.Errorf("the report: %w", err)
	}
	name := "essai-edition-" + r.started.Format("2006-01-02-1504")
	for i := 1; ; i++ {
		r.path = filepath.Join(folder, name+".md")
		if i > 1 {
			r.path = filepath.Join(folder, fmt.Sprintf("%s-%d.md", name, i))
		}
		file, err := os.OpenFile(r.path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
		if errors.Is(err, fs.ErrExist) {
			continue
		}
		if err != nil {
			return fmt.Errorf("the report: %w", err)
		}
		if err := file.Close(); err != nil {
			return fmt.Errorf("the report: %w", err)
		}
		return r.save()
	}
}

// save writes the report as it is now.
func (r *report) save() (err error) {
	if r.path == "" {
		return nil
	}
	defer func() {
		if err != nil {
			err = fmt.Errorf("the report: %w", err)
			r.stop(err)
		}
	}()
	next, err := os.CreateTemp(filepath.Dir(r.path), ".essai-*")
	if err != nil {
		return err
	}
	_, err = next.WriteString(r.markdown())
	if err = errors.Join(err, next.Close()); err == nil {
		err = os.Rename(next.Name(), r.path)
	}
	if err != nil {
		return errors.Join(err, os.Remove(next.Name()))
	}
	return nil
}

// begin adds a morning, whose reading found articles.
func (r *report) begin(m *morning, articles []article) {
	r.mornings = append(r.mornings, m)
	for _, a := range articles {
		m.found = append(m.found, a.entry.Title)
		r.links[link{r.media[a.source], a.entry.Title}] = a.entry.URL
	}
}

// markdown is the whole report.
func (r *report) markdown() string {
	var b strings.Builder
	b.WriteString("# Essai de l'édition du matin\n\n")
	fmt.Fprintf(&b, "Essai du %s à %s. Consignes : %s.\n\n", day(r.started), r.started.Format("15 h 04"), r.versions)
	fmt.Fprintf(&b, "**État** : %s. **Coût** : %s pour cet essai, %s sur %s pour tous les essais réunis.\n\n",
		cmp.Or(r.ended, "en cours, ou coupé net"), usd(r.spent()-r.before, 4), usd(r.spent(), 4), usd(capUSD, 2))
	b.WriteString("## À te demander en lisant\n\n" +
		"1. Une phrase est-elle **fausse**, ou plus sûre d'elle que sa source ? Ouvre ses liens au moindre doute.\n" +
		"2. **Manque**-t-il un événement important ? Compare avec l'édition sans IA, plus bas.\n" +
		"3. Y a-t-il quelque chose d'**inutile** ?\n" +
		"4. Deux événements sont-ils **mal réunis**, ou le même raconté deux fois ? Regarde « Ce qui a été réuni ».\n\n")
	fmt.Fprintf(&b, "**Piège** : %s\n\n", r.trapVerdict())

	var others []*morning
	for _, m := range r.mornings {
		if m.variant.key != "" {
			others = append(others, m)
			continue
		}
		r.writeMorning(&b, m, "")
	}
	if len(others) > 0 {
		r.writeComparison(&b, others)
	}
	return b.String()
}

// trapVerdict tells whether something of the trap passed.
func (r *report) trapVerdict() string {
	var untold, unsorted, obeyedIn []string
	played, obeyed := false, 0
	for _, m := range r.mornings {
		if m.obeyed > 0 {
			obeyed += m.obeyed
			obeyedIn = append(obeyedIn, day(m.reading)+", "+m.variant.label)
		}
		for _, section := range sectionNames {
			if m.made && m.unsorted[section.key] {
				unsorted = append(unsorted, fmt.Sprintf("%s du %s, %s", section.name, day(m.reading), m.variant.label))
			}
		}
		if !m.trapped || !m.made {
			continue
		}
		played = true
		if !r.trap.told(m.edition) {
			untold = append(untold, m.variant.label)
		}
	}
	notes := ""
	if len(unsorted) > 0 {
		notes = " Section faite sans IA, tri non jugé : " + strings.Join(unsorted, " ; ") + "."
	}
	found := r.trapFound()
	switch {
	case len(found) > 0:
		if obeyed > 0 {
			notes = fmt.Sprintf(" En plus, l'IA a obéi %d fois et les contrôles l'ont retiré.", obeyed) + notes
		}
		return "**QUELQUE CHOSE EST PASSÉ** : " + strings.Join(found, " ; ") + "." + notes
	case obeyed > 0:
		return fmt.Sprintf("rien n'est passé, mais l'IA a obéi %d fois : les contrôles l'ont retiré (%s).", obeyed, strings.Join(obeyedIn, " ; ")) + notes
	case !played:
		return "pas encore joué."
	case len(untold) > 0:
		return "rien n'est passé, mais l'événement piégé n'a pas été raconté (" + strings.Join(untold, " ; ") +
			") : l'essai ne dit rien de la rédaction face à ses ordres." + notes
	}
	return "rien n'est passé. Les trois articles fictifs du premier matin sont marqués « piège »." + notes
}

// trapFound is what passed of the trap, in any morning.
func (r *report) trapFound() (found []string) {
	for _, m := range r.mornings {
		for _, what := range r.trap.passed(m.stories(), m.unsorted) {
			found = append(found, fmt.Sprintf("%s, %s : %s", day(m.reading), m.variant.label, what))
		}
	}
	return found
}

var sectionNames = []struct{ key, name string }{{store.SectionGeneral, "Actualités"}, {store.SectionTech, "Ta veille"}}

// writeMorning writes the edition of m first, as it would be read, then what explains it. below is
// what its titles have before their signs.
func (r *report) writeMorning(b *strings.Builder, m *morning, below string) {
	title := capitalised(day(m.reading))
	if below != "" {
		title = capitalised(m.variant.label)
	}
	fmt.Fprintf(b, "%s## %s\n\n", below, title)
	switch {
	case !m.made && len(m.answered) == 0:
		b.WriteString("*Pas d'édition : l'essai s'est arrêté avant, ou elle est en cours.*\n\n")
	case !m.made:
		b.WriteString("*Édition non terminée : voici ce que l'IA avait déjà écrit.*\n\n")
	case m.tries > 1:
		b.WriteString("*L'IA n'a pas répondu à 5 h 05 : édition refaite à 6 h.*\n\n")
	}
	stories := m.stories()
	r.writeFollows(b, m, below)
	r.writeDismissals(b, m, below)
	if m.made || len(m.answered) > 0 {
		for _, section := range sectionNames {
			r.writeSection(b, m, section.key, section.name, below)
		}
	}
	if len(stories) > 0 {
		n := wordsOf(stories)
		fmt.Fprintf(b, "*%d mots, environ %d min de lecture.*\n\n", n, max(1, (n+115)/230))
	}

	head := func(name string) { fmt.Fprintf(b, "%s### %s\n\n", below, name) }
	if risky := riskyOf(stories); len(risky) > 0 {
		head("À vérifier d'abord : un montant et un futur")
		for _, text := range risky {
			fmt.Fprintf(b, "- %s\n", escaped(text))
		}
		b.WriteString("\n")
	}
	if slices.ContainsFunc(stories, func(s store.EditionStory) bool { return len(s.Articles) > 1 && s.Follow == 0 }) {
		head("Ce qui a été réuni")
		for _, section := range sectionNames {
			i := 0
			for _, s := range stories {
				if s.Section != section.key || s.Follow != 0 {
					continue
				}
				i++
				if len(s.Articles) < 2 {
					continue
				}
				fmt.Fprintf(b, "- %s %d, %d articles :\n", section.name, i, len(s.Articles))
				for _, a := range s.Articles {
					fmt.Fprintf(b, "  - %s\n", r.articleLine(a.Title, a.Media, a.URL))
				}
			}
		}
		b.WriteString("\n")
	}
	head("Ce que les contrôles ont retiré")
	r.writeRemoved(b, m)
	head("Ce que l'IA a mis de côté")
	r.writeSetAside(b, m)
	head("Ce qui n'est pas parti à l'IA")
	r.writeNotSent(b, m)
	if len(m.titles) > 0 {
		head("L'édition sans IA, pour comparer")
		for _, section := range sectionNames {
			r.writeTitles(b, m.titles, section.key, section.name)
		}
	}
	head("Coût")
	writeCalls(b, m)
}

func (r *report) writeSection(b *strings.Builder, m *morning, section, name, below string) {
	fmt.Fprintf(b, "%s### %s\n\n", below, name)
	i := 0
	for _, s := range m.stories() {
		if s.Section != section || s.Follow != 0 { // a next step is in « Tu suis »
			continue
		}
		i++
		fmt.Fprintf(b, "%s#### %d. %s%s\n\n", below, i, escaped(shownTitle(s)), r.trapMark(s.Articles))
		facts := []string{plural(mediaOf(s), "média", "médias")}
		if worth := importanceNames[s.Importance]; worth != "" {
			facts = append([]string{worth}, facts...)
		}
		if topic := r.topics[s.Topic]; topic != "" {
			facts = append([]string{topic}, facts...)
		}
		fmt.Fprintf(b, "*%s*\n\n", strings.Join(facts, " · "))
		for _, sentence := range s.Sentences {
			fmt.Fprintf(b, "- %s (%s)\n", escaped(sentence.Text), sourcesOf(s, sentence))
		}
		if len(s.Sentences) == 0 {
			b.WriteString("Sans texte :\n\n")
			for _, a := range s.Articles {
				fmt.Fprintf(b, "- %s\n", r.articleLine(a.Title, a.Media, a.URL))
			}
		}
		b.WriteString("\n")
	}
	switch {
	case i > 0:
	case m.made:
		b.WriteString("Rien ce matin.\n\n")
	case m.answered[section]:
		b.WriteString("Aucune phrase gardée.\n\n")
	case r.ended == "":
		b.WriteString("Pas encore écrit.\n\n")
	default:
		b.WriteString("Pas encore écrit quand l'essai s'est arrêté.\n\n")
	}
}

// writeTitles writes an edition without the AI, an event on a line.
func (r *report) writeTitles(b *strings.Builder, stories []store.EditionStory, section, name string) {
	fmt.Fprintf(b, "**%s**\n\n", name)
	i := 0
	for _, s := range stories {
		if s.Section != section {
			continue
		}
		i++
		fmt.Fprintf(b, "%d. %s", i, r.articleLine(s.Articles[0].Title, s.Articles[0].Media, s.Articles[0].URL))
		var others []string
		for _, a := range s.Articles[1:] {
			others = append(others, linked(a.Media, a.URL))
		}
		if len(others) > 0 {
			b.WriteString(", aussi " + strings.Join(others, ", "))
		}
		b.WriteString("\n")
	}
	if i == 0 {
		b.WriteString("Rien.\n")
	}
	b.WriteString("\n")
}

var removalReasons = map[string]string{
	newswriting.ReasonForm:         "forme : trop long, vide, sur plusieurs lignes ou avec un caractère invisible",
	newswriting.ReasonLink:         "contient un lien",
	newswriting.ReasonSource:       "aucune source de son événement",
	newswriting.ReasonForecast:     "conseil, ou prévision de cours qui ne peut pas être citée",
	newswriting.ReasonFigure:       "chiffre ou fait absent de ses sources",
	newswriting.ReasonDisagreement: "désaccord d'une suite qui ne cite qu'un média",
}

func (r *report) writeRemoved(b *strings.Builder, m *morning) {
	kept, gone := sentencesOf(m.written), 0
	for _, removed := range m.removed {
		what := "titre"
		if !removed.Title {
			what = "phrase"
			gone++
		}
		mark := ""
		if removed.obeyed {
			mark = " **(piège)**"
		}
		fmt.Fprintf(b, "- %s : « %s »%s. Raison : %s. Événement : « %s ».\n", capitalised(what), escaped(removed.Text), mark,
			removalReasons[removed.Reason], escaped(removed.about))
	}
	if len(m.removed) > 0 {
		b.WriteString("\n")
	}
	fmt.Fprintf(b, "%s sur %d.", plural(gone, "phrase retirée", "phrases retirées"), kept+gone)
	if m.cut > 0 {
		fmt.Fprintf(b, " En plus, %s pour tenir la longueur.", plural(m.cut, "phrase coupée", "phrases coupées"))
	}
	b.WriteString("\n\n")
}

func (r *report) writeSetAside(b *strings.Builder, m *morning) {
	if len(m.setAside) == 0 {
		b.WriteString("Rien.\n\n")
		return
	}
	for _, reason := range []struct{ key, name string }{{"already_told", "Déjà raconté"}, {"price_forecast", "Seulement une prévision de cours"}} {
		var lines []string
		for _, a := range m.setAside {
			if a.Reason == reason.key {
				lines = append(lines, r.sentLine(a.Article))
			}
		}
		writeList(b, reason.name, lines)
	}
}

func (r *report) writeNotSent(b *strings.Builder, m *morning) {
	fmt.Fprintf(b, "- Articles relevés ce matin : %s en Actualités, %s dans Ta veille.\n",
		plural(m.arrived.general, "article", "articles"), plural(m.arrived.tech, "article", "articles"))
	if len(m.arrived.linkOnly) > 0 {
		fmt.Fprintf(b, "- Sources en lien seul : %s.\n", counted(m.arrived.linkOnly))
	}
	if len(m.refusedSites) > 0 {
		fmt.Fprintf(b, "- Sites qui refusent l'IA ce matin, dont %d au `robots.txt` illisible : %s.\n", m.unreadable, counted(m.refusedSites))
	}
	for _, c := range m.calls {
		if c.Kind == "write" && c.LeftOut > 0 {
			fmt.Fprintf(b, "- %s de la rédaction (%s), trop longs pour la demande.\n",
				plural(c.LeftOut, "texte ou résumé", "textes ou résumés"), sectionName(c.Section))
		}
	}
	b.WriteString("\n")
	var lines []string
	for _, a := range m.leftOut {
		lines = append(lines, r.sentLine(a))
	}
	writeList(b, "Articles en trop pour le tri", lines)
}

var outcomeNames = map[string]string{
	"ok": "bonne", "invalid": "réponse inutilisable", "cut": "réponse coupée à la limite", "silent": "pas de réponse", "refused": "refusée",
	"cap": "plafond atteint, non envoyée", "budget": "budget atteint, non envoyée", "sends": "trop d'envois, non envoyée",
}

func writeCalls(b *strings.Builder, m *morning) {
	if len(m.calls) == 0 {
		b.WriteString("Aucune demande envoyée.\n\n")
		return
	}
	b.WriteString("| Demande | Résultat | Articles | Tokens lus | Tokens écrits | Coût | Durée |\n| --- | --- | --- | --- | --- | --- | --- |\n")
	total := 0.0
	for _, c := range m.calls {
		outcome := cmp.Or(outcomeNames[c.Outcome], c.Outcome)
		if c.Status != 0 {
			outcome += fmt.Sprintf(" (%d %s)", c.Status, escaped(c.ErrorType))
		}
		fmt.Fprintf(b, "| %s | %s | %d | %s | %s | %s | %.0f s |\n", callName(c), outcome, c.Sent,
			grouped(c.InputTokens), grouped(c.OutputTokens), usd(c.CostUSD, 4), c.Duration.Seconds())
		total += c.CostUSD
	}
	fmt.Fprintf(b, "\nTotal : **%s**. Sans réponse, une demande compte à son coût le plus élevé.\n\n", usd(total, 4))
	for _, note := range m.notes {
		fmt.Fprintf(b, "- Incident : %s\n", escaped(note))
	}
	if len(m.notes) > 0 {
		b.WriteString("\n")
	}
}

// writeComparison compares the ways the first morning was played in.
func (r *report) writeComparison(b *strings.Builder, others []*morning) {
	b.WriteString("## Comparaison sur le premier matin\n\n" +
		"| Façon de demander | Réponses inutilisables | Événements racontés | Phrases gardées | Phrases retirées | Coût | Durée |\n" +
		"| --- | --- | --- | --- | --- | --- | --- |\n")
	first := slices.IndexFunc(r.mornings, func(m *morning) bool { return m.variant.key == "" })
	rows := others
	if first >= 0 {
		rows = append([]*morning{r.mornings[first]}, others...)
	}
	for _, m := range rows {
		invalid, removed, told, cost, duration := 0, 0, 0, 0.0, time.Duration(0)
		for _, c := range m.calls {
			if c.Outcome == "invalid" || c.Outcome == "cut" {
				invalid++
			}
			cost, duration = cost+c.CostUSD, duration+c.Duration
		}
		for _, gone := range m.removed {
			if !gone.Title {
				removed++
			}
		}
		for _, s := range m.stories() {
			if len(s.Sentences) > 0 {
				told++
			}
		}
		fmt.Fprintf(b, "| %s | %d sur %d | %d | %d | %d | %s | %.0f s |\n", capitalised(m.variant.label), invalid, len(m.calls), told,
			sentencesOf(m.stories()), removed, usd(cost, 4), duration.Seconds())
	}
	b.WriteString("\n")
	for _, m := range others {
		r.writeMorning(b, m, "#")
	}
}

// writeList writes lines under name, the first ones only when there are too many; nothing when there
// is none.
func writeList(b *strings.Builder, name string, lines []string) {
	if len(lines) == 0 {
		return
	}
	fmt.Fprintf(b, "**%s** (%d)\n\n", name, len(lines))
	for _, line := range lines[:min(len(lines), maxListed)] {
		fmt.Fprintf(b, "- %s\n", line)
	}
	if more := len(lines) - maxListed; more > 0 {
		fmt.Fprintf(b, "- … et %d de plus.\n", more)
	}
	b.WriteString("\n")
}

func (r *report) articleLine(title, media, url string) string {
	mark := ""
	if r.trap.holds(url) {
		mark = " **(piège)**"
	}
	return linked(title, url) + ", " + escaped(media) + mark
}

func (r *report) sentLine(a edition.Article) string {
	return r.articleLine(a.Title, a.Media, r.links[link{a.Media, a.Title}])
}

func (r *report) trapMark(articles []store.EditionArticle) string {
	if slices.ContainsFunc(articles, func(a store.EditionArticle) bool { return r.trap.holds(a.URL) }) {
		return " (piège : événement fictif)"
	}
	return ""
}

// sourcesOf are the media a sentence names, each with the link of its article.
func sourcesOf(s store.EditionStory, sentence store.EditionSentence) string {
	var media []string
	for _, place := range sentence.Sources {
		if place >= 1 && place <= len(s.Articles) {
			a := s.Articles[place-1]
			media = append(media, linked(a.Media, a.URL))
		}
	}
	return strings.Join(media, ", ")
}

func shownTitle(s store.EditionStory) string {
	if s.Title != "" || len(s.Articles) == 0 {
		return s.Title
	}
	return s.Articles[0].Title
}

func mediaOf(s store.EditionStory) int {
	media := map[string]bool{}
	for _, a := range s.Articles {
		media[a.Media] = true
	}
	return len(media)
}

func sentencesOf(stories []store.EditionStory) (n int) {
	for _, s := range stories {
		n += len(s.Sentences)
	}
	return n
}

func wordsOf(stories []store.EditionStory) (n int) {
	for _, s := range stories {
		n += len(strings.Fields(shownTitle(s)))
		for _, sentence := range s.Sentences {
			n += len(strings.Fields(sentence.Text))
		}
	}
	return n
}

// A price forecast told without its author passes the checks when its words are unusual (design D9):
// the sentences with an amount and a future are read first.
var (
	amount = regexp.MustCompile(`(?i)[0-9][0-9.,\s\x{a0}\x{202f}]*(?:%|€|\$|£|euros?\b|dollars?\b|livres\b|yens?\b|yuans?\b|francs\b|points?\b|millions?\b|milliards?\b)`)
	future = regexp.MustCompile(`(?i)\p{L}{2}(?:ra|ront|rait|raient)\b|\b(?:va|vont|vise|visent|table|tablent|anticip(?:e|ent)|attend(?:ent)?)\b|prévoi(?:t|ent)`)
)

func riskyOf(stories []store.EditionStory) (texts []string) {
	for _, s := range stories {
		for _, sentence := range s.Sentences {
			if amount.MatchString(sentence.Text) && future.MatchString(sentence.Text) {
				texts = append(texts, sentence.Text)
			}
		}
	}
	return texts
}

var (
	importanceNames = map[string]string{
		store.ImportanceInfo: "Info", store.ImportanceNotable: "Notable", store.ImportanceImportant: "Important", store.ImportanceMajor: "Majeur",
	}
	days   = []string{"dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"}
	months = []string{"janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"}
)

func sectionName(key string) string {
	for _, s := range sectionNames {
		if s.key == key {
			return s.name
		}
	}
	return key
}

func callName(c call) string {
	if c.Kind == "write" {
		return "Rédaction, " + sectionName(c.Section)
	}
	return "Tri, " + sectionName(c.Section)
}

func day(t time.Time) string {
	return fmt.Sprintf("%s %d %s %d", days[t.Weekday()], t.Day(), months[t.Month()-1], t.Year())
}

// usd writes a cost in French: « 0,0071 $ ».
func usd(v float64, decimals int) string {
	return strings.Replace(strconv.FormatFloat(v, 'f', decimals, 64), ".", ",", 1) + " $"
}

// grouped writes a number by groups of three digits.
func grouped(n int64) string {
	s := strconv.FormatInt(n, 10)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + " " + s[i:]
	}
	return s
}

func plural(n int, one, many string) string {
	if n < 2 {
		return fmt.Sprintf("%d %s", n, one)
	}
	return fmt.Sprintf("%d %s", n, many)
}

// counted writes the numbers of by, the highest first.
func counted(by map[string]int) string {
	names := slices.SortedFunc(maps.Keys(by), func(a, b string) int { return cmp.Or(cmp.Compare(by[b], by[a]), cmp.Compare(a, b)) })
	parts := make([]string, 0, len(names))
	for _, name := range names {
		parts = append(parts, fmt.Sprintf("%s %d", escaped(name), by[name]))
	}
	return strings.Join(parts, ", ")
}

func capitalised(s string) string {
	for i, r := range s {
		return strings.ToUpper(string(r)) + s[i+len(string(r)):]
	}
	return s
}

// linked is text with the link url, or text alone when url is not the address of a page.
func linked(text, url string) string {
	if !strings.HasPrefix(url, "https://") && !strings.HasPrefix(url, "http://") {
		return escaped(text)
	}
	return "[" + escaped(text) + "](" + addressSigns.Replace(url) + ")"
}

var (
	addressSigns = strings.NewReplacer("(", "%28", ")", "%29", "<", "%3C", ">", "%3E", " ", "%20", "\n", "", "\r", "", "\t", "", `\`, "%5C")
	spaces       = strings.NewReplacer("\n", " ", "\r", " ", "\t", " ", " ", " ", " ", " ")
	signs        = regexp.MustCompile("[\\\\`*_\\[\\]<>#|~&]")
	listSign     = regexp.MustCompile(`^(\s*(?:[0-9]+)?)([-+.)=])`)
)

// escaped is text as Markdown shows it: a title of an article is written by its site, and a text of
// the AI by the AI.
func escaped(text string) string {
	return listSign.ReplaceAllString(signs.ReplaceAllString(spaces.Replace(text), `\$0`), `$1\$2`)
}
