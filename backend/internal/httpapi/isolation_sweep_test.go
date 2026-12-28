package httpapi_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net/http"
	"slices"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The sweep of every operation of the contract (user-isolation, E4-12): for the API as a whole,
// no answer to a user reveals another user's data and no call of a user changes another user's
// data (RG-90, ADR-0022), and nothing of a private item nor of the other user reaches the AI
// (RG-12). The subtests follow openspec/changes/user-isolation/specs/user-isolation/spec.md, one
// per scenario, named after it and grouped by requirement. The per-route isolation tests
// (isolation_test.go and each change's) stay: the sweep adds the proof for the whole API, and
// fails when an operation of the contract arrives without its entry in sweepEntries.
//
// The sweep runs in both directions: as the owner of testToken (marker-pomme) facing the owner
// of otherToken (marker-poire), then the other way round, so that neither the first user nor the
// first library written is favoured. In each direction the sweep runs
// once, on one fixture (design D7): every call of sweepEntries is sent as the user and its
// answer recorded; the other user's state is read before the calls and again after each write
// operation; the scenarios then check what was recorded.

const (
	// Every title, note, annotation, tag and category name of a user carries their marker, and
	// so do the bytes of their images (design D2).
	ownerMarker  = "marker-pomme" // the owner of testToken
	secondMarker = "marker-poire" // the owner of otherToken
	// The texts of the private items carry a secret of their own as well, never sent to the AI.
	ownerSecret  = "confidentiel-pomme"
	secondSecret = "confidentiel-poire"
	// sameLinkURL is captured by the other user, then by the user during the sweep.
	sameLinkURL = "https://example.com/meme-lien"
	// keptPageURL is a page that an edition of the other user alone gives, marked as refusing the AI;
	// the user keeps it during the sweep (news-keep design D10).
	keptPageURL = "https://example.com/meme-page"
	// sweepClientID is the client id of a capture of the other user, sent again by the user.
	sweepClientID = "01JB8Z6Q4M1X2Y3Z4A5B6C7D9C"
	// unknownAssetID and unknownNumber are identifiers nobody has: the answer to an identifier
	// of the other user must equal the answer to them.
	unknownAssetID = "01JB8Z6Q4M1X2Y3Z4A5B6C7D9D"
	unknownNumber  = int64(999999)
	// The shared content types of the sweep (ADR-0022): userType is proposed for an item of the
	// user, otherType and otherNamedType for items of the other user; the user creates createdType,
	// then deletes it. None carries a marker.
	userType       = "carnet_a"
	otherType      = "carnet_b"
	otherNamedType = "carnet_c"
	createdType    = "carnet_d"
)

// sharedTypes are the content types the sweep renames, accepts or merges: their changes reach
// every user (ADR-0022), so the other user's items of these types are compared without their
// type and updated_at (design D3).
var sharedTypes = map[string]bool{userType: true, otherType: true, otherNamedType: true}

// sharedTypeNames are the names the sweep gives its shared types, and the name the user gives
// otherNamedType (sweepRenamedType).
var sharedTypeNames = map[string]string{
	userType: "Carnet A", otherType: "Carnet B", otherNamedType: "Carnet C", createdType: "Carnet D",
	"renamed": "Carnet partagé",
}

// userLibrary is a user of the sweep and what they own (design D2).
type userLibrary struct {
	token, userID, marker, secret string
	// Items captured through the API, queued (no extraction worker runs in the fixture).
	sameLink, link, privateLink, note, privateNote, image string
	// Items written through the store, at every processing status.
	extracted, privateExtracted, failed, privateFailed string
	submitted, analysed, privateAnalysed, deleted      string
	// An analysed item linked to analysed, whose sentence carries the marker (RG-144), as what was found
	// on the web about it does, with the page it cites (RG-143).
	linked string
	// answeredAt is the date of the answers to the requests of its note, which carry the marker (RG-158).
	answeredAt time.Time
	// The image of the captured image item, and its bytes.
	assetID    string
	imageBytes []byte
	// The covers of the extracted link and of the private analysed one (RG-147), whose bytes carry the
	// marker.
	coverID, privateCoverID string
	// Categories: a root, its subcategory, an empty root and a proposed root; the third and fourth
	// levels under the subcategory; a second branch, whose two lower levels have the names of sub
	// and third, to merge with the first (RG-51, RG-74). Two tags.
	root, sub, empty, proposed     int64
	third, fourth                  int64
	branch, branchSub, branchThird int64
	tag, secondTag                 int64
	// What they follow of the watch (sweepWatch): a topic of their own with a source of its own, and
	// the source sweepSharedFeed, which both users have.
	topic, feed, sharedFeed int64
	// syncToken is a sync token of the user taken once their library is written.
	syncToken string
}

// namedItem is an item of a library and what it is.
type namedItem struct{ name, id string }

// items lists every item of l, the deleted one included.
func (l *userLibrary) items() []namedItem {
	all := []namedItem{
		{"link", l.link},
		{"private link", l.privateLink},
		{"note", l.note},
		{"private note", l.privateNote},
		{"image", l.image},
		{"extracted item", l.extracted},
		{"private extracted item", l.privateExtracted},
		{"failed item", l.failed},
		{"private failed item", l.privateFailed},
		{"submitted item", l.submitted},
		{"analysed item", l.analysed},
		{"private analysed item", l.privateAnalysed},
		{"linked item", l.linked},
		{"deleted item", l.deleted},
	}
	if l.sameLink != "" {
		all = append(all, namedItem{"link the user captures too", l.sameLink})
	}
	return all
}

// private lists the private items of l.
func (l *userLibrary) private() []string {
	return []string{l.privateLink, l.privateNote, l.privateExtracted, l.privateFailed, l.privateAnalysed}
}

// sweepLibrary writes the library of lib's user: through the API where it can (captures of
// links, notes and an image; categories; corrections; reading; a review), through the store for
// the states the API cannot write (extracted, failed, submitted and analysed items, a proposed
// category, costs). The other user's library holds sameLinkURL and a capture with sweepClientID.
func (f fixture) sweepLibrary(t *testing.T, lib *userLibrary, other bool) {
	t.Helper()
	m, secret := lib.marker, lib.secret
	text := func(s string) *string { return &s }
	captured := func(body members) string {
		t.Helper()
		f.clock.Advance(time.Minute)
		_, item := capturedItem(t, f.capture(t, lib.token, body.json(t)), http.StatusCreated)
		id, _ := item["id"].(string)
		return id
	}
	titled := func(id, title string) { storetest.SetTitle(t, f.dbPath, lib.userID, id, title) }
	if other {
		lib.sameLink = captured(members{"url": sameLinkURL, "user_note": "note " + m})
		titled(lib.sameLink, "commun "+m+" même lien")
	}
	lib.link = captured(members{"url": "https://example.com/" + m + "/lien", "user_note": "note " + m})
	titled(lib.link, "commun "+m+" lien")
	lib.privateLink = captured(members{"url": "https://example.com/" + m + "/prive", "user_note": "note " + m + " " + secret, "is_private": true})
	titled(lib.privateLink, "commun "+m+" "+secret)
	lib.note = captured(members{"note": "commun texte " + m})
	privateNote := members{"note": "commun texte " + m + " " + secret, "is_private": true}
	if other {
		privateNote["client_id"] = sweepClientID
	}
	lib.privateNote = captured(privateNote)
	lib.imageBytes = append(imagetest.PNG(8, 8), "octets "+m...)
	contentType, image := multipartBody(t, imagePart(lib.imageBytes), field("user_note", "image "+m))
	_, item := capturedItem(t, f.do(t, http.MethodPost, "/api/items", lib.token, contentType, string(image)), http.StatusCreated)
	lib.image, _ = item["id"].(string)
	lib.assetID, _ = singleAsset(t, item)["id"].(string)

	category := func(body members) int64 {
		t.Helper()
		return idOf(t, wantCategory(t, f.postCategory(t, lib.token, body.json(t)), http.StatusCreated))
	}
	lib.root = category(members{"name": m + " racine", "description": "description " + m})
	lib.sub = category(members{"name": m + " sous", "parent_id": lib.root})
	lib.third = category(members{"name": m + " troisieme", "parent_id": lib.sub})
	lib.fourth = category(members{"name": m + " quatrieme", "parent_id": lib.third})
	lib.branch = category(members{"name": m + " branche", "color": "#AA0000", "icon": "hammer"})
	lib.branchSub = category(members{"name": m + " sous", "parent_id": lib.branch})
	lib.branchThird = category(members{"name": m + " troisieme", "parent_id": lib.branchSub})
	lib.empty = category(members{"name": m + " vide"})
	lib.proposed = storetest.AddCategory(t, f.dbPath, lib.userID, storetest.NewCategory{
		Name: m + " proposee", Status: "proposed", ProposalReason: text("raison " + m),
	})
	capturedItem(t, f.patchItem(t, lib.token, lib.link, members{
		"annotations": "annotation " + m, "is_pinned": true, "tags": []string{m + "-etiquette", m + "-autre"}, "category_id": lib.sub,
		"secondary_category_ids": []int64{lib.fourth},
	}.json(t)), http.StatusOK)
	tags := storetest.TagIDs(t, f.dbPath, lib.userID)
	lib.tag, lib.secondTag = tags[m+"-etiquette"], tags[m+"-autre"]
	if lib.tag == 0 || lib.secondTag == 0 {
		t.Fatalf("tags %v, want %s-etiquette and %s-autre", tags, m, m)
	}
	capturedItem(t, f.putProgress(t, lib.token, lib.link, `{"read_progress": 0.5}`), http.StatusOK)

	seeded := func(s seed) string { t.Helper(); return f.seed(t, lib.userID, s).id }
	lib.extracted = seeded(seed{title: "commun " + m + " extrait", extracted: "contenu " + m, note: text("note " + m)})
	lib.privateExtracted = seeded(seed{title: "commun " + m + " " + secret, extracted: "contenu " + m + " " + secret, private: true})
	lib.failed = seeded(seed{title: "commun " + m + " en échec", extracted: "contenu " + m, failed: true, category: &lib.root})
	storetest.SetLastError(t, f.dbPath, lib.userID, lib.failed, store.LastErrorInvalidResponse)
	lib.privateFailed = seeded(seed{title: "commun " + m + " " + secret, extracted: "contenu " + secret, private: true, failed: true, category: &lib.branchThird})
	lib.submitted = seeded(seed{title: "commun " + m + " soumis", extracted: "contenu " + m})
	storetest.SetAnalysisState(t, f.dbPath, lib.userID, lib.submitted, "submitted", nil, 0)
	lib.privateAnalysed = seeded(seed{
		title: "commun " + m + " " + secret, extracted: "contenu " + secret, private: true, analysed: true, category: &lib.fourth,
		fiche: summaryFiche(t, "résumé "+m+" "+secret), annotations: text("annotation " + m + " " + secret),
	})
	lib.linked = seeded(seed{
		title: "commun " + m + " relié", extracted: "contenu " + m, analysed: true, category: &lib.sub,
		fiche: summaryFiche(t, "autre résumé "+m),
	})
	// What the user did to two fiches (fiche-passages): a passage in its place, and one of a former fiche.
	for id, words := range map[string]string{lib.privateAnalysed: m + " " + secret, lib.linked: m} {
		for n, analysedAt := range []time.Time{*f.storedItem(t, lib.userID, id).AnalyzedAt, fixtureStart.AddDate(-1, 0, 0)} {
			capturedItem(t, f.patchItem(t, lib.token, id, passageBody(members{
				"id": passageID(n), "change": "annotated", "analyzed_at": analysedAt, "path": "summary", "hippo_text": "résumé " + words,
				"hippo_quantity": nil, "text": "commun passage " + words, "quantity": nil,
			}).json(t)), http.StatusOK)
		}
	}
	// A review completed: what was analysed until now is reviewed, what follows is to review.
	reviewedUntil := f.review(t, lib.token).ReviewedUntil
	if reviewedUntil == nil {
		t.Fatal("the review has no reviewed_until after an analysis")
	}
	f.completedAs(t, lib.token, doneBody(*reviewedUntil))
	f.clock.Advance(time.Hour)
	lib.analysed = seeded(seed{
		title: "commun " + m + " analysé", extracted: "contenu " + m, analysed: true, category: &lib.sub,
		fiche: summaryFiche(t, "résumé "+m), annotations: text("annotation " + m),
	})
	storetest.Relate(t, f.store, lib.userID, lib.linked, lib.analysed, "Donne le détail "+m+".")
	storetest.Supplement(t, f.store, lib.userID, lib.linked, storetest.Cited(t, "Trouvé "+m+".", "https://"+m+".example.com/"+m))
	lib.answeredAt = f.clock.Now()
	search := storetest.Answered(store.RequestWeb, "cherche "+m, "Question "+m, lib.answeredAt)
	search.Sentences = []store.WebSentence{storetest.Cited(t, "Cherché "+m+".", "https://"+m+".example.com/"+m)}
	comparison := storetest.Answered(store.RequestCompare, "compare "+m, "Comparé "+m, lib.answeredAt)
	comparison.Compared = []store.FicheRows{storetest.Compared(lib.analysed, [3]string{"Aspect " + m, "Ici " + m, "Autre " + m})}
	storetest.SetRequest(t, f.dbPath, lib.userID, lib.linked, search)
	storetest.SetRequest(t, f.dbPath, lib.userID, lib.linked, comparison)
	lib.coverID = f.covered(t, lib.userID, lib.extracted, "couverture "+m).ID
	lib.privateCoverID = f.covered(t, lib.userID, lib.privateAnalysed, "couverture "+m+" "+secret).ID
	lib.deleted = seeded(seed{title: "commun " + m + " supprimé"})
	storetest.DeleteItem(t, f.dbPath, lib.userID, lib.deleted)
	// A batch, an immediate analysis and a call of an edition cost this Paris month.
	suffix := map[bool]string{false: "1", true: "2"}[other]
	f.batchSpent(t, lib.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7E0"+suffix, f.clock.Now().Add(-time.Hour), 0.25)
	storetest.InsertAnalysisCall(t, f.dbPath, lib.userID, storetest.AnalysisCall{
		ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7E1" + suffix, ItemID: lib.analysed, Input: 1000, Output: 200, CostUSD: 0.125,
		CreatedAt: f.clock.Now().Add(-time.Hour),
	})
	storetest.AddEditionCall(t, f.store, lib.userID, f.clock.Now().Add(-time.Hour), 0.0625)
	storetest.GiveVoice(t, f.store, lib.userID, lib.analysed, f.clock.Now(), store.VoiceRead, "transcription "+m, 0.03125)
	// An edition of the same day for both users, and one of a day that the other user alone has.
	days := []string{sweepEditionDay}
	if other {
		days = append(days, sweepOtherEditionDay)
	}
	articles := []store.EditionArticle{{
		Source: m, Media: "média " + m, Title: "article " + m, URL: "https://example.com/" + m + "/veille", PublishedAt: fixtureStart,
	}}
	if other {
		articles = append(articles, store.EditionArticle{
			Source: m, Media: "média " + m, Title: "autre article " + m, URL: keptPageURL, NormalizedURL: keptPageURL, PublishedAt: fixtureStart, LinkOnly: true,
		})
	}
	for _, day := range days {
		storetest.AddEdition(t, f.store, lib.userID, store.Edition{Date: day, MadeAt: fixtureStart, Stories: []store.EditionStory{{
			Section: store.SectionTech, Title: "évènement " + m, Topic: "java", TopicName: "thème " + m,
			Articles:  articles,
			Sentences: []store.EditionSentence{{Text: "phrase " + m, Sources: []int{1}}},
		}}})
	}
	// The event of the edition of the day followed, under the same identifier for both users; the
	// other user follows the event of their day alone too (news-follow).
	f.followed(t, lib.token, newFollow(sweepFollowID, sweepEditionDay, fixtureStart, "tech", 1), http.StatusCreated)
	if other {
		f.followed(t, lib.token, newFollow(sweepOtherFollowID, sweepOtherEditionDay, fixtureStart, "tech", 1), http.StatusCreated)
		// A swipe setting of their own (edition-gestures), the user keeping the defaults.
		wantBody[members](t, f.do(t, http.MethodPut, gesturesPath, lib.token, "application/json", `{"right": "keep", "left": "follow"}`), "EditionGestures")
		// A swipe setting of « À lire » of their own (item-gestures), the user keeping the defaults.
		wantBody[members](t, f.do(t, http.MethodPut, itemGesturesPath, lib.token, "application/json", `{"right": "correct", "left": "annotate"}`), "ItemGestures")
	}
	// A recipe in the shopping list and a line typed by hand. The other user has one more line; the
	// change ids are the same for both, as the line ids: a user never meets the other's.
	put := putRecipe("C01", "R01", "recette "+m, 6, 1.5, ingredient("A01", "ingrédient "+m, "quantité "+m))
	put["put_recipe"].(members)["item_id"] = lib.privateAnalysed
	f.changed(t, lib.token, put, addLine("C02", "A21", "course "+m))
	if other {
		f.changed(t, lib.token, addLine("C03", sweepOtherLine, "autre course "+m))
	}
}

// sweepOtherLine is a line of the shopping list that the other user alone has, and sweepUnknownLine
// one nobody has.
const sweepOtherLine, sweepUnknownLine = "A22", "A99"

// sweepFollowID is the identifier of a follow of each user, sweepOtherFollowID one of the other user
// alone, and unknownFollowID one nobody has.
const (
	sweepFollowID      = "01JFQ0F0110W000000000000S1"
	sweepOtherFollowID = "01JFQ0F0110W000000000000S2"
	unknownFollowID    = "01JFQ0F0110W000000000000S9"
)

var (
	// sweepEditionDay is the day of the edition of each user, the one the sweep runs on.
	sweepEditionDay = fixtureStart.Format(time.DateOnly)
	// sweepOtherEditionDay is a day whose edition the other user alone has, and unknownEditionDay
	// one without any: the answer to the first must equal the answer to the second.
	sweepOtherEditionDay = fixtureStart.AddDate(0, 0, -1).Format(time.DateOnly)
	unknownEditionDay    = fixtureStart.AddDate(0, 0, -2).Format(time.DateOnly)
)

// sweepSharedFeed is the address of a source of both users.
const sweepSharedFeed = "https://commun.example/feed"

// sweepWatch gives lib's user, through the API, a topic whose name and words carry their marker, a
// source of it whose site does too, and the source both users have.
func (s *sweep) sweepWatch(t *testing.T, lib *userLibrary) {
	t.Helper()
	m := lib.marker
	send := func(path string, body members, schema string) int64 {
		t.Helper()
		answer, _ := wantAnswer[struct {
			ID int64 `json:"id"`
		}](t, s.f.do(t, http.MethodPost, path, lib.token, "application/json", body.json(t)), http.StatusCreated, schema)
		return answer.ID
	}
	s.sites.feed(m+".example/feed", "source "+m, feedItem(m, s.f.clock.Now()))
	s.sites.feed("autre-"+m+".example/feed", "autre source "+m)
	s.sites.feed("commun.example/feed", "Commun")
	lib.topic = send("/api/news/topics", members{"name": "thème " + m, "text": "mots " + m, "feed_ids": []int64{}, "catalogue_feeds": []string{}}, "NewsTopic")
	lib.feed = send("/api/news/feeds", members{"url": m + ".example/feed", "section": "tech", "topic_ids": []int64{lib.topic}}, "NewsFeed")
	lib.sharedFeed = send("/api/news/feeds", members{"url": sweepSharedFeed, "section": "general", "topic_ids": []int64{}}, "NewsFeed")
}

// summaryFiche is a fiche of the generic template whose summary is summary.
func summaryFiche(t *testing.T, summary string) string {
	t.Helper()
	return members{"template": "generic", "summary": summary, "sections": []any{}, "key_points": []any{}}.json(t)
}

// sweepCall is one request of the sweep, sent as the user.
type sweepCall struct {
	what              string
	method, path      string
	contentType, body string // application/json when body is set and contentType is not
	public            bool   // sent without a token
	status            int
	problemType       string // the type of the problem answered, when set
	follow            bool   // follows next_cursor; the path then holds a query
	// A foreign call targets an identifier of the other user; unknownPath and unknownBody are the
	// same call with an identifier nobody has, whose answer it must equal.
	foreign                  bool
	unknownPath, unknownBody string
}

func sweepGet(what, path string, status int) sweepCall {
	return sweepCall{what: what, method: http.MethodGet, path: path, status: status}
}

// sweepPages is a GET of every page of a list, from path.
func sweepPages(what, path string) sweepCall {
	c := sweepGet(what, path, http.StatusOK)
	c.follow = true
	return c
}

func sweepSend(what, method, path, body string, status int) sweepCall {
	return sweepCall{what: what, method: method, path: path, body: body, status: status}
}

// refused is c answered by a problem of problemType.
func (c sweepCall) refused(problemType string) sweepCall {
	c.problemType = problemType
	return c
}

// asUnknown makes c a foreign call, whose answer must equal that of path and body.
func (c sweepCall) asUnknown(path, body string) sweepCall {
	c.foreign, c.unknownPath, c.unknownBody = true, path, body
	return c
}

// sweepEntry gives the calls of one operation of the contract; write operations are followed by
// a read of the other user's state.
type sweepEntry struct {
	op    string
	write bool
	calls func(t *testing.T, s *sweep) []sweepCall
}

// foreignItemCalls sends method on the path of each of the other user's items, suffix appended,
// each answered as unknownItemID.
func foreignItemCalls(method, suffix, body string, status int, items ...namedItem) []sweepCall {
	calls := make([]sweepCall, 0, len(items))
	for _, it := range items {
		calls = append(calls, sweepSend("the other user's "+it.name, method, "/api/items/"+it.id+suffix, body, status).
			asUnknown("/api/items/"+unknownItemID+suffix, body))
	}
	return calls
}

// sweepEntries are the calls of every operation of the contract, in the order of design D3b:
// reads first, then writes, each finding what it needs. A new operation of the contract needs
// its entry here: TestIsolationSweep fails without it.
var sweepEntries = []sweepEntry{
	{op: "getHealth", calls: func(*testing.T, *sweep) []sweepCall {
		c := sweepGet("the health check", "/healthz", http.StatusOK)
		c.public = true
		return []sweepCall{c}
	}},
	{op: "listItems", calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		list := func(what string, pairs ...string) sweepCall {
			return sweepPages(what, "/api/items?"+params(append(pairs, "limit", "3")...))
		}
		unknown := func(name string) string {
			return "/api/items?" + params(name, idKey(unknownNumber), "limit", "3")
		}
		return []sweepCall{
			list("every item"),
			list("a search of a word of both users", "q", "commun"),
			list("a search of the other user's word", "q", "poire"),
			list("the user's category", "category", idKey(u.root)),
			list("the user's subcategory", "category", idKey(u.sub)),
			list("the user's category of the fourth level", "category", idKey(u.fourth)),
			list("the user's tag", "tag", idKey(u.tag)),
			list("a shared type of the other user's items", "type", otherType),
			list("the user's type", "type", userType),
			list("failed items", "status", "failed"),
			list("pinned items", "pinned", "true"),
			list("items to read", "read_status", "to_read"),
			list("unsorted items", "unsorted", "true"),
			list("the other user's category", "category", idKey(o.root)).asUnknown(unknown("category"), ""),
			list("the other user's subcategory", "category", idKey(o.sub)).asUnknown(unknown("category"), ""),
			list("the other user's category of the fourth level", "category", idKey(o.fourth)).asUnknown(unknown("category"), ""),
			list("the other user's proposed category", "category", idKey(o.proposed)).asUnknown(unknown("category"), ""),
			list("the other user's tag", "tag", idKey(o.tag)).asUnknown(unknown("tag"), ""),
		}
	}},
	{op: "getItem", calls: func(_ *testing.T, s *sweep) []sweepCall {
		var calls []sweepCall
		for _, it := range s.user.items() {
			status := http.StatusOK
			if it.id == s.user.deleted {
				status = http.StatusNotFound
			}
			calls = append(calls, sweepGet("the user's "+it.name, "/api/items/"+it.id, status))
		}
		return append(calls, foreignItemCalls(http.MethodGet, "", "", http.StatusNotFound, s.other.items()...)...)
	}},
	{op: "getAsset", calls: func(_ *testing.T, s *sweep) []sweepCall {
		return []sweepCall{
			sweepGet("the user's image", "/api/assets/"+s.user.assetID, http.StatusOK),
			sweepGet("the other user's image", "/api/assets/"+s.other.assetID, http.StatusNotFound).
				asUnknown("/api/assets/"+unknownAssetID, ""),
			sweepGet("the user's cover", "/api/assets/"+s.user.coverID, http.StatusOK),
			sweepGet("the other user's cover", "/api/assets/"+s.other.coverID, http.StatusNotFound).
				asUnknown("/api/assets/"+unknownAssetID, ""),
			sweepGet("the cover of the other user's private item", "/api/assets/"+s.other.privateCoverID, http.StatusNotFound).
				asUnknown("/api/assets/"+unknownAssetID, ""),
		}
	}},
	{op: "syncChanges", calls: func(_ *testing.T, s *sweep) []sweepCall {
		return []sweepCall{
			sweepPages("a full sync", "/api/sync?limit=5"),
			sweepPages("a sync since the user's library", "/api/sync?"+params("sync_token", s.user.syncToken, "limit", "5")),
		}
	}},
	{op: "getReview", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the review", "/api/review", http.StatusOK)}
	}},
	{op: "listEditions", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the editions", "/api/editions", http.StatusOK)}
	}},
	{op: "getEdition", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{
			sweepGet("the edition", "/api/editions/"+sweepEditionDay, http.StatusOK),
			sweepGet("the other user's edition", "/api/editions/"+sweepOtherEditionDay, http.StatusNotFound).
				asUnknown("/api/editions/"+unknownEditionDay, ""),
		}
	}},
	{op: "getEditionGestures", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the swipe setting", gesturesPath, http.StatusOK)}
	}},
	{op: "getItemGestures", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the swipe setting of « À lire »", itemGesturesPath, http.StatusOK)}
	}},
	{op: "getShoppingList", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the shopping list", shoppingPath, http.StatusOK)}
	}},
	{op: "listFollows", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the follows", "/api/follows", http.StatusOK)}
	}},
	{op: "getFollow", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{
			sweepGet("the user's follow", "/api/follows/"+sweepFollowID, http.StatusOK),
			sweepGet("the other user's follow", "/api/follows/"+sweepOtherFollowID, http.StatusNotFound).
				asUnknown("/api/follows/"+unknownFollowID, ""),
		}
	}},
	{op: "listCategories", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the categories", "/api/categories", http.StatusOK)}
	}},
	{op: "listContentTypes", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the content types", "/api/content-types", http.StatusOK)}
	}},
	{op: "listTags", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the tags", "/api/tags", http.StatusOK)}
	}},
	{op: "getStats", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the statistics", "/api/stats", http.StatusOK)}
	}},
	{op: "exportArchive", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the export", "/api/export", http.StatusOK)}
	}},
	{op: "createItem", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		m := s.user.marker
		capture := func(what string, body members, status int) sweepCall {
			return sweepSend(what, http.MethodPost, "/api/items", body.json(t), status)
		}
		contentType, image := multipartBody(t, imagePart(s.user.imageBytes), field("user_note", "autre image "+m))
		imageCall := sweepSend("an image", http.MethodPost, "/api/items", string(image), http.StatusCreated)
		imageCall.contentType = contentType
		return []sweepCall{
			capture(sweepSameLink, members{"url": sameLinkURL, "user_note": "note " + m}, http.StatusCreated),
			capture(sweepSameLinkAgain, members{"url": sameLinkURL, "user_note": "autre note " + m}, http.StatusOK),
			capture("a page of an edition of the other user", members{"url": keptPageURL, "source": "rss"}, http.StatusCreated),
			capture(sweepOtherClientID, members{"note": "texte " + m, "client_id": sweepClientID}, http.StatusCreated),
			capture("a note", members{"note": "commun note " + m}, http.StatusCreated),
			capture("a private link", members{"url": "https://example.com/" + m + "/nouveau", "is_private": true}, http.StatusCreated),
			imageCall,
		}
	}},
	{op: "updateItem", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		m := u.marker
		calls := []sweepCall{
			sweepSend("the user's link", http.MethodPatch, "/api/items/"+u.link, members{
				"annotations": "autre annotation " + m, "is_pinned": false, "tags": []string{m + "-etiquette", m + "-troisieme"},
				"category_id": u.root, "secondary_category_ids": []int64{u.sub, u.fourth}, "content_type": "tip", "user_note": "autre note " + m,
			}.json(t), http.StatusOK),
			sweepSend("the user's note made private", http.MethodPatch, "/api/items/"+u.note, `{"is_private": true}`, http.StatusOK),
			sweepSend("the user's link in the other user's category", http.MethodPatch, "/api/items/"+u.link,
				members{"category_id": o.root}.json(t), http.StatusBadRequest).refused(problemUnknownCategory).
				asUnknown("/api/items/"+u.link, members{"category_id": unknownNumber}.json(t)),
			sweepSend("the user's link also in the other user's category", http.MethodPatch, "/api/items/"+u.link,
				members{"secondary_category_ids": []int64{u.sub, o.root}}.json(t), http.StatusBadRequest).refused(problemUnknownCategory).
				asUnknown("/api/items/"+u.link, members{"secondary_category_ids": []int64{u.sub, unknownNumber}}.json(t)),
		}
		return append(calls, foreignItemCalls(http.MethodPatch, "", `{"is_pinned": true, "annotations": "intrus", "removed_passage": "`+passageID(0)+`"}`, http.StatusNotFound,
			namedItem{"link", o.link}, namedItem{"private note", o.privateNote}, namedItem{"image", o.image},
			namedItem{"analysed item", o.analysed}, namedItem{"deleted item", o.deleted})...)
	}},
	{op: "updateReadingProgress", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		calls := []sweepCall{
			sweepSend("the user's link read", http.MethodPut, "/api/items/"+u.link+"/progress", `{"read_status": "read"}`, http.StatusOK),
			sweepSend("the user's analysed item", http.MethodPut, "/api/items/"+u.analysed+"/progress", `{"read_progress": 0.25}`, http.StatusOK),
		}
		return append(calls, foreignItemCalls(http.MethodPut, "/progress", `{"read_status": "read"}`, http.StatusNotFound,
			namedItem{"link", o.link}, namedItem{"private note", o.privateNote}, namedItem{"deleted item", o.deleted})...)
	}},
	{op: "analyzeItem", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		// For the user's extracted item, the one call: a tip in the user's own Dev category.
		asUser := s.f
		asUser.userID = u.userID
		s.f.ai.ScriptMessages(asUser.validAnswer(t, newTipFiche))
		analyze := func(what, id string, status int) sweepCall {
			return sweepSend(what, http.MethodPost, "/api/items/"+id+"/analyze", "", status)
		}
		calls := []sweepCall{
			analyze("the user's extracted item", u.extracted, http.StatusOK),
			analyze("the user's private extracted item", u.privateExtracted, http.StatusConflict).refused(problemPrivateItem),
			analyze("the user's private failed item", u.privateFailed, http.StatusConflict).refused(problemPrivateItem),
			analyze("the user's private analysed item", u.privateAnalysed, http.StatusConflict).refused(problemPrivateItem),
		}
		return append(calls, foreignItemCalls(http.MethodPost, "/analyze", "", http.StatusNotFound,
			namedItem{"extracted item", o.extracted}, namedItem{"private extracted item", o.privateExtracted},
			namedItem{"failed item", o.failed}, namedItem{"analysed item", o.analysed})...)
	}},
	{op: "retryItem", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		calls := []sweepCall{
			sweepSend("the user's failed item", http.MethodPost, "/api/items/"+u.failed+"/retry", "", http.StatusOK),
			sweepSend("the user's private failed item", http.MethodPost, "/api/items/"+u.privateFailed+"/retry", "", http.StatusConflict).
				refused(problemPrivateItem),
		}
		return append(calls, foreignItemCalls(http.MethodPost, "/retry", "", http.StatusNotFound,
			namedItem{"failed item", o.failed}, namedItem{"analysed item", o.analysed}, namedItem{"private failed item", o.privateFailed})...)
	}},
	// « Another user's post is not found » of share-preview (link-preview).
	{op: "putSharePreview", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		picture := string(s.user.imageBytes)
		_, item := capturedItem(t, s.f.capture(t, s.user.token, `{"url": "`+longRedditAddress(1)+`"}`), http.StatusCreated)
		post, _ := item["id"].(string)
		calls := append([]sweepCall{
			sweepSend("the user's post", http.MethodPut, "/api/items/"+post+"/share-preview", picture, http.StatusNoContent),
			sweepSend("the user's link", http.MethodPut, "/api/items/"+s.user.link+"/share-preview", picture, http.StatusConflict).refused(noSharePreviewType),
		}, foreignItemCalls(http.MethodPut, "/share-preview", picture, http.StatusNotFound, s.other.items()...)...)
		for i := range calls {
			calls[i].contentType = "image/png"
		}
		return calls
	}},
	{op: "completeReview", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		reviewedUntil := s.f.review(t, s.user.token).ReviewedUntil
		if reviewedUntil == nil {
			t.Fatal("the user's review has no reviewed_until")
		}
		return []sweepCall{sweepSend("the user's review", http.MethodPost, "/api/review/done", doneBody(*reviewedUntil), http.StatusOK)}
	}},
	{op: "markEditionRead", write: true, calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{
			sweepSend("the user's edition read", http.MethodPut, "/api/editions/"+sweepEditionDay+"/read", "", http.StatusOK),
			sweepSend("the other user's edition read", http.MethodPut, "/api/editions/"+sweepOtherEditionDay+"/read", "", http.StatusNotFound).
				asUnknown("/api/editions/"+unknownEditionDay+"/read", ""),
		}
	}},
	// « An event of another user cannot be marked » of edition-reading (edition-redesign): the other
	// user's event of an edition of the same day, made at the same time, then of a day they alone have.
	{op: "markEditionStory", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		mark := func(dismissed bool) string {
			return members{"made_at": fixtureStart.Format(time.RFC3339), "dismissed": dismissed}.json(t)
		}
		path := func(day string, id int64) string { return fmt.Sprintf("/api/editions/%s/stories/%d", day, id) }
		own := s.storyID(t, s.user.token, sweepEditionDay)
		theirs, theirsAlone := s.storyID(t, s.other.token, sweepEditionDay), s.storyID(t, s.other.token, sweepOtherEditionDay)
		return []sweepCall{
			sweepSend("the user's event dismissed", http.MethodPatch, path(sweepEditionDay, own), mark(true), http.StatusOK),
			sweepSend("an event of the other user's edition of the same day dismissed", http.MethodPatch, path(sweepEditionDay, theirs),
				mark(true), http.StatusNotFound).asUnknown(path(sweepEditionDay, unknownNumber), mark(true)),
			sweepSend("an event of the other user's edition dismissed", http.MethodPatch, path(sweepOtherEditionDay, theirsAlone),
				mark(true), http.StatusNotFound).asUnknown(path(unknownEditionDay, unknownNumber), mark(true)),
			sweepSend("the user's event put back", http.MethodPatch, path(sweepEditionDay, own), mark(false), http.StatusOK),
		}
	}},
	// « Two users have their own setting » of edition-gestures (edition-redesign).
	{op: "setEditionGestures", write: true, calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepSend("the user's swipe setting", http.MethodPut, gesturesPath, `{"right": "none", "left": "none"}`, http.StatusOK)}
	}},
	// « Two users have their own setting of « À lire » » of item-gestures (reading-gestures).
	{op: "setItemGestures", write: true, calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepSend("the user's swipe setting of « À lire »", http.MethodPut, itemGesturesPath, `{"right": "none", "left": "none"}`, http.StatusOK)}
	}},
	{op: "followEvent", write: true, calls: func(t *testing.T, _ *sweep) []sweepCall {
		follow := func(id, day string) string { return newFollow(id, day, fixtureStart, "tech", 1).json(t) }
		return []sweepCall{
			sweepSend("the user's event followed again", http.MethodPost, "/api/follows", follow(sweepFollowID, sweepEditionDay), http.StatusOK),
			// The other user's identifier, on the user's event already followed, answers the user's follow, never theirs.
			sweepSend("the user's event followed with the other user's identifier", http.MethodPost, "/api/follows",
				follow(sweepOtherFollowID, sweepEditionDay), http.StatusOK),
			sweepSend("an event of the other user's edition followed", http.MethodPost, "/api/follows",
				follow(unknownFollowID, sweepOtherEditionDay), http.StatusNotFound).
				asUnknown("/api/follows", follow(unknownFollowID, unknownEditionDay)),
		}
	}},
	{op: "changeFollow", write: true, calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{
			sweepSend("the user's follow stopped", http.MethodPatch, "/api/follows/"+sweepFollowID, `{"stopped": true}`, http.StatusOK),
			sweepSend("the other user's follow stopped", http.MethodPatch, "/api/follows/"+sweepOtherFollowID, `{"stopped": true}`, http.StatusNotFound).
				asUnknown("/api/follows/"+unknownFollowID, `{"stopped": true}`),
			sweepSend("the user's follow taken up again", http.MethodPatch, "/api/follows/"+sweepFollowID, `{"stopped": false}`, http.StatusOK),
		}
	}},
	{op: "changeShoppingList", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		m := s.user.marker
		send := func(what string, changes ...members) sweepCall {
			return sweepSend(what, http.MethodPost, shoppingChanges, members{"changes": changes}.json(t), http.StatusOK)
		}
		// The answer echoes the item_id sent: the user's own.
		put := putRecipe("C13", "R01", "recette "+m, 8, 2, ingredient("A01", "ingrédient "+m, nil), ingredient("A02", "nouveau "+m, nil))
		put["put_recipe"].(members)["item_id"] = s.user.privateAnalysed
		foreign := func(what string, body func(line string) members) sweepCall {
			return send(what, body(sweepOtherLine)).asUnknown(shoppingChanges, members{"changes": []members{body(sweepUnknownLine)}}.json(t))
		}
		return []sweepCall{
			send("the user's list changed", put, addLine("C14", "A23", "course "+m), tickLines("C15", true, "A01", "A21"), removeLines("C16", "A21")),
			// C03 is the id of a change of the other user, which does not count for the user.
			send("a change with the id of one of the other user's", addLine("C03", "A24", "course "+m)),
			foreign("the other user's line ticked", func(line string) members { return tickLines("C"+line[1:], true, line) }),
			foreign("the other user's line removed", func(line string) members { return removeLines("D"+line[1:], line) }),
		}
	}},
	{op: "createCategory", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		m := u.marker
		create := func(what string, body members, status int) sweepCall {
			return sweepSend(what, http.MethodPost, "/api/categories", body.json(t), status)
		}
		return []sweepCall{
			create("a root category", members{"name": m + " nouvelle"}, http.StatusCreated),
			create("a subcategory", members{"name": m + " nouvelle sous", "parent_id": u.root}, http.StatusCreated),
			create("a subcategory of the other user's category", members{"name": m + " intruse", "parent_id": o.root}, http.StatusBadRequest).
				refused(problemUnknownCategory).
				asUnknown("/api/categories", members{"name": m + " intruse", "parent_id": unknownNumber}.json(t)),
			create("a category of the fifth level", members{"name": m + " cinquieme", "parent_id": u.fourth, "icon": "film"}, http.StatusCreated),
			create("a category under the other user's fourth level", members{"name": m + " intruse", "parent_id": o.fourth}, http.StatusBadRequest).
				refused(problemUnknownCategory).
				asUnknown("/api/categories", members{"name": m + " intruse", "parent_id": unknownNumber}.json(t)),
		}
	}},
	{op: "updateCategory", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		edit := func(what string, id int64, body members, status int) sweepCall {
			return sweepSend(what, http.MethodPatch, categoryPath(id), body.json(t), status)
		}
		return []sweepCall{
			edit("the user's category", u.root, members{"description": "autre description " + u.marker, "color": "#AA0000", "icon": "book"}, http.StatusOK),
			edit("the user's proposed category accepted", u.proposed, members{"status": "active"}, http.StatusOK),
			edit("the other user's category", o.root, members{"name": "intruse"}, http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber), members{"name": "intruse"}.json(t)),
			edit("the icon of the other user's category", o.root, members{"icon": "film"}, http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber), members{"icon": "film"}.json(t)),
			edit("the other user's proposed category", o.proposed, members{"status": "active"}, http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber), members{"status": "active"}.json(t)),
			edit("the user's category under the other user's", u.empty, members{"parent_id": o.root}, http.StatusBadRequest).
				refused(problemUnknownCategory).
				asUnknown(categoryPath(u.empty), members{"parent_id": unknownNumber}.json(t)),
			edit("the user's branch moved under their fourth level", u.branch, members{"parent_id": u.fourth}, http.StatusOK),
			edit("the user's root moved below itself", u.root, members{"parent_id": u.branchThird}, http.StatusBadRequest).refused(problemCategoryLoop),
			edit("the user's third level under the other user's fourth", u.third, members{"parent_id": o.fourth}, http.StatusBadRequest).
				refused(problemUnknownCategory).
				asUnknown(categoryPath(u.third), members{"parent_id": unknownNumber}.json(t)),
			edit("the other user's fourth level under the user's root", o.fourth, members{"parent_id": u.root}, http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber), members{"parent_id": u.root}.json(t)),
		}
	}},
	{op: "arrangeCategories", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		arrange := func(what string, moves, orders []members, status int) sweepCall {
			return sweepSend(what, http.MethodPatch, "/api/categories", arrangement(moves, orders).json(t), status)
		}
		foreign := func(what string, body func(id int64) (moves, orders []members), id int64) sweepCall {
			moves, orders := body(id)
			unknownMoves, unknownOrders := body(unknownNumber)
			return arrange(what, moves, orders, http.StatusBadRequest).refused(problemUnknownCategory).
				asUnknown("/api/categories", arrangement(unknownMoves, unknownOrders).json(t))
		}
		return []sweepCall{
			arrange("the user's categories moved and in order", []members{move(u.empty, u.third)},
				[]members{order(0, u.proposed, u.root), order(u.third, u.empty, u.fourth)}, http.StatusNoContent),
			foreign("the other user's category moved to the root", func(id int64) (moves, orders []members) {
				return []members{move(id, 0)}, nil
			}, o.sub),
			foreign("the user's category moved under the other user's", func(id int64) (moves, orders []members) {
				return []members{move(u.empty, id)}, nil
			}, o.root),
			foreign("the other user's category among the user's roots", func(id int64) (moves, orders []members) {
				return nil, []members{order(0, u.root, id)}
			}, o.root),
			foreign("the categories under the other user's fourth level", func(id int64) (moves, orders []members) {
				return nil, []members{order(id, u.root)}
			}, o.fourth),
			foreign("the categories of the other user in order", func(id int64) (moves, orders []members) {
				return nil, []members{order(u.root, id)}
			}, o.sub),
		}
	}},
	{op: "mergeCategory", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		merge := func(what string, id, target int64, status int) sweepCall {
			return sweepSend(what, http.MethodPost, categoryPath(id)+"/merge", members{"target_id": target}.json(t), status)
		}
		return []sweepCall{
			merge("the user's proposed category into their root", u.proposed, u.root, http.StatusOK),
			merge("the other user's category into the user's", o.proposed, u.root, http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber)+"/merge", members{"target_id": u.root}.json(t)),
			merge("the user's category into the other user's", u.sub, o.root, http.StatusBadRequest).refused(problemUnknownCategory).
				asUnknown(categoryPath(u.sub)+"/merge", members{"target_id": unknownNumber}.json(t)),
			merge("the user's root into a category below it", u.root, u.branchThird, http.StatusBadRequest).refused(problemInvalidMergeTarget),
			merge("the user's branch reunited with the one above it", u.branch, u.root, http.StatusOK),
			merge("the user's third level into the other user's fourth", u.third, o.fourth, http.StatusBadRequest).refused(problemUnknownCategory).
				asUnknown(categoryPath(u.third)+"/merge", members{"target_id": unknownNumber}.json(t)),
			merge("the other user's third level into the user's", o.third, u.third, http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber)+"/merge", members{"target_id": u.third}.json(t)),
		}
	}},
	{op: "deleteCategory", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		return []sweepCall{
			sweepSend("the user's empty category", http.MethodDelete, categoryPath(u.empty), "", http.StatusNoContent),
			sweepSend("the other user's empty category", http.MethodDelete, categoryPath(o.empty), "", http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber), ""),
			sweepSend("the other user's category", http.MethodDelete, categoryPath(o.root), "", http.StatusNotFound).
				asUnknown(categoryPath(unknownNumber), ""),
		}
	}},
	{op: "createContentType", write: true, calls: func(t *testing.T, _ *sweep) []sweepCall {
		create := func(what, name string, status int) sweepCall {
			return sweepSend(what, http.MethodPost, "/api/content-types",
				members{"name": name, "description": "Des carnets fictifs."}.json(t), status)
		}
		return []sweepCall{
			create("a content type for every user", sharedTypeNames[createdType], http.StatusCreated),
			create("the name of a type of the other user's item", sharedTypeNames[otherType], http.StatusConflict).refused(problemNameTaken),
		}
	}},
	{op: "updateContentType", write: true, calls: func(t *testing.T, _ *sweep) []sweepCall {
		return []sweepCall{
			sweepSend(sweepRenamedType, http.MethodPatch, typePath(otherNamedType),
				members{"name": sharedTypeNames["renamed"]}.json(t), http.StatusOK),
			sweepSend(sweepAcceptedType, http.MethodPatch, typePath(userType), `{"status": "active"}`, http.StatusOK),
		}
	}},
	{op: "mergeContentType", write: true, calls: func(t *testing.T, _ *sweep) []sweepCall {
		return []sweepCall{
			sweepSend(sweepMergedType, http.MethodPost, typePath(otherType)+"/merge", members{"target_key": userType}.json(t), http.StatusOK),
		}
	}},
	{op: "deleteContentType", write: true, calls: func(*testing.T, *sweep) []sweepCall {
		remove := func(what, key string, status int) sweepCall {
			return sweepSend(what, http.MethodDelete, typePath(key), "", status)
		}
		return []sweepCall{
			remove("the type created by the sweep", createdType, http.StatusNoContent),
			remove(sweepRefusedDeletion, otherNamedType, http.StatusConflict).refused(problemTypeNotEmpty),
		}
	}},
	{op: "updateTag", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		return []sweepCall{
			sweepSend("the user's tag", http.MethodPatch, tagPath(u.secondTag), members{"name": u.marker + "-renomme"}.json(t), http.StatusOK),
			sweepSend("the other user's tag", http.MethodPatch, tagPath(o.tag), `{"name": "intrus"}`, http.StatusNotFound).
				asUnknown(tagPath(unknownNumber), `{"name": "intrus"}`),
		}
	}},
	{op: "mergeTag", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		merge := func(what string, id, target int64, status int) sweepCall {
			return sweepSend(what, http.MethodPost, tagPath(id)+"/merge", members{"target_id": target}.json(t), status)
		}
		return []sweepCall{
			merge("the user's tag into another of theirs", u.secondTag, u.tag, http.StatusOK),
			merge("the other user's tag into the user's", o.tag, u.tag, http.StatusNotFound).
				asUnknown(tagPath(unknownNumber)+"/merge", members{"target_id": u.tag}.json(t)),
			merge("the user's tag into the other user's", u.tag, o.tag, http.StatusBadRequest).refused(problemUnknownTag).
				asUnknown(tagPath(u.tag)+"/merge", members{"target_id": unknownNumber}.json(t)),
		}
	}},
	{op: "removeRelatedItem", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		remove := func(what, id, other string, status int) sweepCall {
			return sweepSend(what, http.MethodDelete, relatedPath(id, other), "", status)
		}
		return []sweepCall{
			remove("the link of two of the other user's items", o.linked, o.analysed, http.StatusNotFound).
				asUnknown(relatedPath(unknownItemID, unknownItemID), ""),
			remove("the same, the other way round", o.analysed, o.linked, http.StatusNotFound).
				asUnknown(relatedPath(unknownItemID, unknownItemID), ""),
			remove("the user's item and one of the other user's", u.linked, o.analysed, http.StatusNotFound).
				asUnknown(relatedPath(u.linked, unknownItemID), ""),
			remove("two of the user's items without a link", u.link, u.linked, http.StatusNotFound),
			remove("the user's link", u.linked, u.analysed, http.StatusNoContent),
			remove("the user's link again", u.analysed, u.linked, http.StatusNoContent),
		}
	}},
	{op: "removeWebSupplement", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		remove := func(what, id string, status int) sweepCall {
			return sweepSend(what, http.MethodDelete, supplementPath(id), "", status)
		}
		return []sweepCall{
			remove("what was found about the other user's item", o.linked, http.StatusNotFound).
				asUnknown(supplementPath(unknownItemID), ""),
			remove("the user's item without a supplement", u.link, http.StatusNotFound),
			remove("what was found about the user's item", u.linked, http.StatusNoContent),
			remove("the same again", u.linked, http.StatusNoContent),
		}
	}},
	{op: "removeRequestAnswer", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		remove := func(what, id, kind string, at time.Time, status int) sweepCall {
			return sweepSend(what, http.MethodDelete, requestPath(id, kind, at), "", status)
		}
		return []sweepCall{
			remove("the answer to a search of the other user's item", o.linked, "web", o.answeredAt, http.StatusNotFound).
				asUnknown(requestPath(unknownItemID, "web", o.answeredAt), ""),
			remove("the comparison of the other user's item", o.linked, "compare", o.answeredAt, http.StatusNotFound).
				asUnknown(requestPath(unknownItemID, "compare", o.answeredAt), ""),
			remove("the user's item without a request", u.link, "web", u.answeredAt, http.StatusNotFound),
			remove("the answer to a search of the user's item", u.linked, "web", u.answeredAt, http.StatusNoContent),
			remove("the same again", u.linked, "web", u.answeredAt, http.StatusNoContent),
			remove("the comparison of the user's item", u.linked, "compare", u.answeredAt, http.StatusNoContent),
		}
	}},
	{op: "deleteItem", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		calls := []sweepCall{
			sweepSend("the user's note", http.MethodDelete, "/api/items/"+u.note, "", http.StatusNoContent),
			sweepSend("the user's private link", http.MethodDelete, "/api/items/"+u.privateLink, "", http.StatusNoContent),
		}
		return append(calls, foreignItemCalls(http.MethodDelete, "", "", http.StatusNotFound,
			namedItem{"link", o.link}, namedItem{"private note", o.privateNote}, namedItem{"image", o.image},
			namedItem{"deleted item", o.deleted})...)
	}},
	{op: "getNewsChoices", calls: func(*testing.T, *sweep) []sweepCall {
		return []sweepCall{sweepGet("the choices of the watch", "/api/news", http.StatusOK)}
	}},
	{op: "lookupFeed", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		return []sweepCall{
			sweepSend("the feed of a source of both users", http.MethodPost, "/api/news/feeds/lookup", members{"address": sweepSharedFeed}.json(t), http.StatusOK),
		}
	}},
	{op: "followTopic", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		body := func(feeds ...int64) string {
			return members{"name": "autre thème " + u.marker, "text": "mots " + u.marker, "feed_ids": feeds, "catalogue_feeds": []string{"rose"}}.json(t)
		}
		return []sweepCall{
			sweepSend("a topic with the other user's source", http.MethodPost, "/api/news/topics", body(u.feed, o.feed), http.StatusBadRequest).
				refused(problemUnknownFeed).asUnknown("/api/news/topics", body(u.feed, unknownNumber)),
			sweepSend("a topic with the user's source", http.MethodPost, "/api/news/topics", body(u.feed), http.StatusCreated),
		}
	}},
	{op: "updateTopic", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		body := members{"name": "thème changé " + u.marker, "text": "mots changés " + u.marker}.json(t)
		// The weight and the refusal of a proposal (dismiss-learns, RG-141).
		weight, decline := `{"weight": "less"}`, `{"decline_less": true}`
		return []sweepCall{
			sweepSend("the user's topic", http.MethodPatch, topicPath(u.topic), body, http.StatusOK),
			sweepSend("the other user's topic", http.MethodPatch, topicPath(o.topic), body, http.StatusNotFound).asUnknown(topicPath(unknownNumber), body),
			sweepSend("the weight of the user's topic", http.MethodPatch, topicPath(u.topic), weight, http.StatusOK),
			sweepSend("the weight of the other user's topic", http.MethodPatch, topicPath(o.topic), weight, http.StatusNotFound).
				asUnknown(topicPath(unknownNumber), weight),
			sweepSend("a refusal for the user's topic", http.MethodPatch, topicPath(u.topic), decline, http.StatusOK),
			sweepSend("a refusal for the other user's topic", http.MethodPatch, topicPath(o.topic), decline, http.StatusNotFound).
				asUnknown(topicPath(unknownNumber), decline),
		}
	}},
	{op: "addFeed", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		body := func(topics ...int64) string {
			return members{"url": "autre-" + u.marker + ".example/feed", "section": "tech", "topic_ids": topics}.json(t)
		}
		return []sweepCall{
			sweepSend("a source for the other user's topic", http.MethodPost, "/api/news/feeds", body(u.topic, o.topic), http.StatusBadRequest).
				refused(problemUnknownTopic).asUnknown("/api/news/feeds", body(u.topic, unknownNumber)),
			sweepSend("a source for the user's topic", http.MethodPost, "/api/news/feeds", body(u.topic), http.StatusCreated),
		}
	}},
	{op: "unlinkFeed", write: true, calls: linkCalls(http.MethodDelete)},
	{op: "linkFeed", write: true, calls: linkCalls(http.MethodPut)},
	{op: "updateFeed", write: true, calls: func(t *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		moved := members{"address": "autre-" + u.marker + ".example/feed"}.json(t)
		return []sweepCall{
			sweepSend("the user's source cut", http.MethodPatch, feedPath(u.feed), `{"active": false}`, http.StatusOK),
			sweepSend("the other user's source cut", http.MethodPatch, feedPath(o.feed), `{"active": false}`, http.StatusNotFound).
				asUnknown(feedPath(unknownNumber), `{"active": false}`),
			sweepSend("the other user's source moved", http.MethodPatch, feedPath(o.sharedFeed), moved, http.StatusNotFound).asUnknown(feedPath(unknownNumber), moved),
		}
	}},
	{op: "retryFeed", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		return []sweepCall{
			sweepSend("the user's source asked", http.MethodPost, feedPath(u.sharedFeed)+"/retry", "", http.StatusOK),
			sweepSend("the other user's source asked", http.MethodPost, feedPath(o.sharedFeed)+"/retry", "", http.StatusNotFound).
				asUnknown(feedPath(unknownNumber)+"/retry", ""),
		}
	}},
	{op: "unfollowTopic", write: true, calls: func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		return []sweepCall{
			sweepSend("the user's topic forgotten", http.MethodDelete, topicPath(u.topic), "", http.StatusNoContent),
			sweepSend("the other user's topic forgotten", http.MethodDelete, topicPath(o.topic), "", http.StatusNotFound).asUnknown(topicPath(unknownNumber), ""),
		}
	}},
}

func relatedPath(id, other string) string { return "/api/items/" + id + "/related/" + other }

func topicPath(id int64) string { return "/api/news/topics/" + idKey(id) }

func feedPath(id int64) string { return "/api/news/feeds/" + idKey(id) }

// linkCalls sends method on the link of the user's source and topic, then with one, the other, or both
// of the other user.
func linkCalls(method string) func(t *testing.T, s *sweep) []sweepCall {
	return func(_ *testing.T, s *sweep) []sweepCall {
		u, o := s.user, s.other
		path := func(topic, feed int64) string { return topicPath(topic) + "/feeds/" + idKey(feed) }
		return []sweepCall{
			sweepSend("the user's source and topic", method, path(u.topic, u.feed), "", http.StatusNoContent),
			sweepSend("the other user's topic", method, path(o.topic, u.feed), "", http.StatusNotFound).asUnknown(path(unknownNumber, u.feed), ""),
			sweepSend("the other user's source", method, path(u.topic, o.feed), "", http.StatusNotFound).asUnknown(path(u.topic, unknownNumber), ""),
			sweepSend("the other user's topic and source", method, path(o.topic, o.feed), "", http.StatusNotFound).asUnknown(path(unknownNumber, unknownNumber), ""),
		}
	}
}

// The calls the scenarios look up by what they are.
const (
	sweepSameLink      = "the link the other user captured"
	sweepSameLinkAgain = "the same link again"
	sweepOtherClientID = "a note with the other user's client id"
	sweepRenamedType   = "the other user's type renamed"
	sweepAcceptedType  = "the user's type accepted"
	sweepMergedType    = "the other user's type merged into the user's"
	// sweepRefusedDeletion is the deletion of a type only an item of the other user has.
	sweepRefusedDeletion = "the type of the other user's item"
)

// sweepCoverage compares the entries with the operations of the contract: the operations
// without entry, the entries of no operation, and the operations with more than one entry.
func sweepCoverage(operations map[string]contractRoute, entries []sweepEntry) (missing, unknown, twice []string) {
	seen := map[string]int{}
	for _, e := range entries {
		seen[e.op]++
		if _, ok := operations[e.op]; !ok {
			unknown = append(unknown, e.op)
		}
		if seen[e.op] == 2 {
			twice = append(twice, e.op)
		}
	}
	for op := range operations {
		if seen[op] == 0 {
			missing = append(missing, op)
		}
	}
	sort.Strings(missing)
	return missing, unknown, twice
}

// matches tells whether method and path, its query aside, are a request of r.
func (r contractRoute) matches(method, path string) bool {
	path, _, _ = strings.Cut(path, "?")
	want, got := strings.Split(r.path, "/"), strings.Split(path, "/")
	if method != r.method || len(want) != len(got) {
		return false
	}
	for i, segment := range want {
		if strings.HasPrefix(segment, "{") {
			if got[i] == "" {
				return false
			}
		} else if got[i] != segment {
			return false
		}
	}
	return true
}

// sweepAnswer is the recorded answer of one request of the sweep.
type sweepAnswer struct {
	op     string
	call   sweepCall
	path   string // the path sent, query included
	status int
	header http.Header
	body   []byte
	// The answer of the same call with an identifier nobody has, for a foreign call.
	unknownStatus int
	unknownBody   []byte
}

// sweep is the sweep under way: its fixture, the two libraries, the answers and the changes of
// the other user's state.
type sweep struct {
	f           fixture
	sites       *newsSites
	user, other *userLibrary
	before      sweepState
	after       sweepState
	// ownChanges is how the user's own state changed while the other user's library was written:
	// an aggregate or a date of the other's counted for the user.
	ownChanges []string
	foreign    foreignValues
	answers    []sweepAnswer
	misrouted  []string // calls that are no request of their operation
	changes    []string // the write operations that changed the other user's state, and how
}

// newSweep writes both libraries on a fixture with the analysis pass and the fake AI service,
// and reads the other user's state. The user is the owner of testToken, or of otherToken when
// reversed; the user's library is written first. The user's own state is read before and after
// the other user's library is written.
func newSweep(t *testing.T, reversed bool) *sweep {
	t.Helper()
	watch := newNewsFixtureWith(t, func(*analysis.PassConfig) {})
	f := watch.fixture
	owner := &userLibrary{token: testToken, userID: f.userID, marker: ownerMarker, secret: ownerSecret}
	second := &userLibrary{token: otherToken, userID: f.otherID, marker: secondMarker, secret: secondSecret}
	s := &sweep{f: f, sites: watch.sites, user: owner, other: second}
	if reversed {
		s.user, s.other = second, owner
	}
	typed := func(lib *userLibrary, item, key, name string) {
		storetest.AddProposedType(t, f.dbPath, lib.userID, item, storetest.NewProposedType{
			Key: key, Name: name, Reason: "Raison du " + strings.ToLower(name),
		})
	}
	f.sweepLibrary(t, s.user, false)
	s.sweepWatch(t, s.user)
	typed(s.user, s.user.analysed, userType, sharedTypeNames[userType])
	pages := f.syncPages(t, s.user.token, "limit=100")
	s.user.syncToken = *pages[len(pages)-1].SyncToken
	own := s.stateOf(t, s.user)
	f.sweepLibrary(t, s.other, true)
	s.sweepWatch(t, s.other)
	typed(s.other, s.other.analysed, otherType, sharedTypeNames[otherType])
	typed(s.other, s.other.extracted, otherNamedType, sharedTypeNames[otherNamedType])
	s.ownChanges = own.diff(s.stateOf(t, s.user))
	s.before = s.stateOf(t, s.other)
	s.foreign = s.before.foreign
	s.foreign.values = append(s.foreign.values,
		foreignValue{"the other user's marker", s.other.marker},
		foreignValue{"the other user's secret", s.other.secret},
		foreignValue{"the other user's image bytes", string(s.other.imageBytes)},
		foreignValue{"the other user's id", s.other.userID},
		foreignValue{"the other user's token", s.other.token},
		foreignValue{"the day of an edition the other user alone has", sweepOtherEditionDay},
		foreignValue{"a follow the other user alone has", sweepOtherFollowID},
	)
	return s
}

// run sends every call of entries as the user, in order, and reads the other user's state after
// each write operation.
func (s *sweep) run(t *testing.T, entries []sweepEntry, operations map[string]contractRoute) {
	t.Helper()
	previous := s.before
	for _, e := range entries {
		route, known := operations[e.op]
		for _, c := range e.calls(t, s) {
			if !known || !route.matches(c.method, c.path) || (c.foreign && !route.matches(c.method, c.unknownPath)) {
				s.misrouted = append(s.misrouted, fmt.Sprintf("%s: %s %s", e.op, c.method, c.path))
			}
			s.call(t, e.op, c)
		}
		if e.write {
			current := s.stateOf(t, s.other)
			if diff := previous.diff(current); len(diff) != 0 {
				s.changes = append(s.changes, e.op+" changed "+strings.Join(diff, "\n\t"))
			}
			previous = current
		}
	}
	s.after = previous
}

// call sends c, every page of it when it follows next_cursor, and records the answers.
func (s *sweep) call(t *testing.T, op string, c sweepCall) {
	t.Helper()
	path := c.path
	for range 50 {
		a := sweepAnswer{op: op, call: c, path: path}
		a.status, a.header, a.body = s.send(t, c, path, c.body)
		if c.foreign && path == c.path {
			a.unknownStatus, _, a.unknownBody = s.send(t, c, c.unknownPath, c.unknownBody)
		}
		s.answers = append(s.answers, a)
		if !c.follow || a.status != http.StatusOK {
			return
		}
		var page struct {
			NextCursor *string `json:"next_cursor"`
		}
		if err := json.Unmarshal(a.body, &page); err != nil {
			t.Fatalf("%s: %s: %v", op, c.what, err)
		}
		if page.NextCursor == nil {
			return
		}
		path = c.path + "&" + params("cursor", *page.NextCursor)
	}
	t.Fatalf("%s: %s: more than 50 pages", op, c.what)
}

func (s *sweep) send(t *testing.T, c sweepCall, path, body string) (int, http.Header, []byte) {
	t.Helper()
	token := s.user.token
	if c.public {
		token = ""
	}
	contentType := c.contentType
	if contentType == "" && body != "" {
		contentType = "application/json"
	}
	resp := s.f.do(t, c.method, path, token, contentType, body)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("%s %s: read body: %v", c.method, path, err)
	}
	return resp.StatusCode, resp.Header, raw
}

// answerOf is the first recorded answer of the call what.
func (s *sweep) answerOf(t *testing.T, what string) sweepAnswer {
	t.Helper()
	for _, a := range s.answers {
		if a.call.what == what {
			return a
		}
	}
	t.Fatalf("no answer to %q", what)
	return sweepAnswer{}
}

// unexpected describes how a's status or problem type differs from its call's, "" when it does
// not.
func (a sweepAnswer) unexpected() string {
	if a.status != a.call.status {
		return fmt.Sprintf("status %d, want %d: %s", a.status, a.call.status, a.body)
	}
	if a.call.problemType != "" {
		var problem struct {
			Type string `json:"type"`
		}
		if json.Unmarshal(a.body, &problem) != nil || problem.Type != a.call.problemType {
			return fmt.Sprintf("problem %s, want the type %s", a.body, a.call.problemType)
		}
	}
	return ""
}

// foreignValue is a value of the other user that no answer to the user may hold.
type foreignValue struct{ name, value string }

// foreignValues are the other user's marker, secret, image bytes, and the identifiers of their
// items, images, categories, tags, topics and sources, collected from their state (design D4).
type foreignValues struct {
	values []foreignValue
	ids    map[string]map[int64]bool // by kind: category, tag, topic, source
}

func noForeignIDs() map[string]map[int64]bool {
	return map[string]map[int64]bool{"category": {}, "tag": {}, "topic": {}, "source": {}}
}

// rootKinds tells which operations answer a category, a tag, a topic or a source at the root of their
// body.
var rootKinds = map[string]string{
	"createCategory": "category", "updateCategory": "category", "mergeCategory": "category",
	"updateTag": "tag", "mergeTag": "tag",
	"followTopic": "topic", "updateTopic": "topic", "addFeed": "source", "updateFeed": "source", "retryFeed": "source",
}

// leaks lists what an answer of op to the request of path sent holds of the other user: in its
// headers, in its body (a JSON document, or the entries of an archive), and,
// for the numeric identifiers, at the places of the body that hold one.
func (v foreignValues) leaks(t *testing.T, op, sent string, header http.Header, body []byte) []string {
	t.Helper()
	var found []string
	search := func(where, text string) {
		for _, value := range v.values {
			if strings.Contains(text, value.value) {
				found = append(found, where+" holds "+value.name)
			}
		}
	}
	for name, values := range header {
		search("the header "+name, name+": "+strings.Join(values, ", "))
	}
	mediaType, _, err := mime.ParseMediaType(header.Get("Content-Type"))
	if err != nil {
		mediaType = ""
	}
	switch mediaType {
	case "application/zip":
		a := openArchive(t, body)
		for _, name := range a.names() {
			search("the entry name "+name, name)
			search("the entry "+name, a.read(t, name))
		}
	case "application/json", "application/problem+json":
		var doc any
		if err := json.Unmarshal(body, &doc); err != nil {
			return append(found, fmt.Sprintf("an unreadable JSON body: %v", err))
		}
		// The instance of a problem echoes the path the request sent: searched only when it is
		// anything else.
		if root, ok := doc.(map[string]any); ok && sent != "" {
			if instance, _ := root["instance"].(string); instance == sent || instance == strings.SplitN(sent, "?", 2)[0] {
				delete(root, "instance")
			}
		}
		text, err := json.Marshal(doc)
		if err != nil {
			t.Fatal(err)
		}
		search("the body", string(text))
		walkIDs(doc, rootKinds[op], func(kind string, id int64) {
			if v.ids[kind][id] {
				found = append(found, fmt.Sprintf("the body holds the other user's %s %d", kind, id))
			}
		})
	default:
		search("the body", string(body))
	}
	return found
}

// walkIDs calls visit with every numeric identifier of doc, of a category, a tag, a topic or a source:
// the id of an object of kind, the members category_id, secondary_category_ids, parent_id, tag_ids,
// feed_id and feed_ids, and the ids of the objects of the arrays categories, proposed_categories, tags,
// topics and feeds.
func walkIDs(doc any, kind string, visit func(kind string, id int64)) {
	switch doc := doc.(type) {
	case map[string]any:
		for name, child := range doc {
			switch name {
			case "id":
				if n, ok := child.(float64); ok && kind != "" {
					visit(kind, int64(n))
				}
			case "category_id", "parent_id":
				if n, ok := child.(float64); ok {
					visit("category", int64(n))
				}
			case "feed_id":
				if n, ok := child.(float64); ok {
					visit("source", int64(n))
				}
			case "secondary_category_ids":
				walkIDs(child, "category ids", visit)
			case "tag_ids":
				walkIDs(child, "tag ids", visit)
			case "feed_ids":
				walkIDs(child, "source ids", visit)
			case "topics":
				walkIDs(child, "topic", visit)
			case "feeds":
				walkIDs(child, "source", visit)
			case "categories", "proposed_categories":
				walkIDs(child, "category", visit)
			case "tags":
				walkIDs(child, "tag", visit)
			default:
				walkIDs(child, "", visit)
			}
		}
	case []any:
		for _, child := range doc {
			if listed, isList := strings.CutSuffix(kind, " ids"); isList {
				if n, ok := child.(float64); ok {
					visit(listed, int64(n))
				}
				continue
			}
			walkIDs(child, kind, visit)
		}
	}
}

// sweepState is a user's state as the API answers them, by part, normalised (design D3); its
// content types, shared by every user, are kept apart and not compared (ADR-0022).
type sweepState struct {
	parts        map[string]string
	contentTypes map[string]map[string]any
	foreign      foreignValues // the identifiers of the user's items, images, categories, tags, topics and sources
	choices      []byte        // of the watch, as answered
	syncBodies   [][]byte      // the pages of the full sync, as answered
}

// stateOf reads everything the API answers the owner of lib: a full sync, the list of items,
// every item and image by id, the review, the statistics, the lists of categories, tags and
// content types, the shopping list, the editions, listed then whole, the choices of the watch, and the export's entries.
func (s *sweep) stateOf(t *testing.T, lib *userLibrary) sweepState {
	t.Helper()
	f := s.f
	st := sweepState{
		parts: map[string]string{}, contentTypes: map[string]map[string]any{},
		foreign: foreignValues{ids: noForeignIDs()},
	}
	pages := f.syncPages(t, lib.token, "limit=10")
	for _, p := range pages {
		st.syncBodies = append(st.syncBodies, p.raw)
	}
	sum := all(pages)
	st.parts["sync: items"] = canonical(t, sortedRows(normalisedItems(sum.Items)))
	st.parts["sync: categories"] = canonical(t, sortedRows(sum.Categories))
	st.parts["sync: tags"] = canonical(t, sortedRows(sum.Tags))
	st.parts["sync: deleted items"] = canonical(t, sortedRows(sum.Deleted.Items))
	st.parts["sync: deleted categories"] = canonical(t, sortedRows(sum.Deleted.Categories))
	st.parts["sync: deleted tags"] = canonical(t, sortedRows(sum.Deleted.Tags))
	st.parts["sync: last review"] = canonical(t, pages[len(pages)-1].LastReviewAt)

	var live, deleted []string
	for _, item := range sum.Items {
		id := key(item)
		live = append(live, id)
		st.foreign.values = append(st.foreign.values, foreignValue{"the other user's item " + id, id})
		assets, _ := item["assets"].([]any)
		for _, asset := range assets {
			if id, ok := asset.(map[string]any)["id"].(string); ok {
				st.foreign.values = append(st.foreign.values, foreignValue{"the other user's image " + id, id})
				st.parts["asset "+id] = string(s.readOK(t, "/api/assets/"+id, lib.token, http.StatusOK))
			}
		}
		if cover, _ := item["cover"].(map[string]any); cover != nil {
			id, _ := cover["id"].(string)
			st.foreign.values = append(st.foreign.values, foreignValue{"the other user's cover " + id, id})
			st.parts["cover "+id] = string(s.readOK(t, "/api/assets/"+id, lib.token, http.StatusOK))
		}
	}
	for _, item := range sum.Deleted.Items {
		id := key(item)
		deleted = append(deleted, id)
		st.foreign.values = append(st.foreign.values, foreignValue{"the other user's deleted item " + id, id})
	}
	for _, rows := range [][]map[string]any{sum.Categories, sum.Deleted.Categories} {
		for _, row := range rows {
			if id, ok := row["id"].(float64); ok {
				st.foreign.ids["category"][int64(id)] = true
			}
		}
	}
	for _, rows := range [][]map[string]any{sum.Tags, sum.Deleted.Tags} {
		for _, row := range rows {
			if id, ok := row["id"].(float64); ok {
				st.foreign.ids["tag"][int64(id)] = true
			}
		}
	}
	for _, id := range live {
		st.parts["item "+id] = normalisedBody(t, s.readOK(t, "/api/items/"+id, lib.token, http.StatusOK))
	}
	for _, id := range deleted {
		st.parts["item "+id] = normalisedBody(t, s.readOK(t, "/api/items/"+id, lib.token, http.StatusNotFound))
	}

	var listed []map[string]any
	query := "limit=10"
	for range 50 {
		p := f.listItems(t, lib.token, query)
		listed = append(listed, p.Entries...)
		if p.Next == nil {
			break
		}
		query = "limit=10&" + params("cursor", *p.Next)
	}
	st.parts["list"] = canonical(t, normalisedItems(listed))

	var review map[string]any
	if err := json.Unmarshal(f.review(t, lib.token).raw, &review); err != nil {
		t.Fatal(err)
	}
	delete(review, "proposed_content_types")
	st.parts["review"] = normalisedBody(t, canonicalBytes(t, review))
	for _, path := range []string{"/api/stats", "/api/categories", "/api/tags", shoppingPath} {
		st.parts[path] = string(s.readOK(t, path, lib.token, http.StatusOK))
	}
	follows, raw := f.followList(t, lib.token)
	st.parts["follows"] = string(raw)
	for _, head := range follows {
		st.parts["follow "+head.ID] = string(s.readOK(t, "/api/follows/"+head.ID, lib.token, http.StatusOK))
	}
	editions, raw := wantBody[struct {
		Editions []editionHead `json:"editions"`
	}](t, f.get(t, "/api/editions", lib.token), "EditionList")
	st.parts["editions"] = string(raw)
	for _, head := range editions.Editions {
		st.parts["edition "+head.Date] = string(s.readOK(t, "/api/editions/"+head.Date, lib.token, http.StatusOK))
	}
	st.parts["swipe setting"] = string(s.readOK(t, gesturesPath, lib.token, http.StatusOK))
	st.parts["swipe setting of « À lire »"] = string(s.readOK(t, itemGesturesPath, lib.token, http.StatusOK))
	choices, raw := wantBody[choicesBody](t, f.get(t, "/api/news", lib.token), "NewsChoices")
	st.parts["choices of the watch"], st.choices = string(raw), raw
	for _, topic := range choices.Topics {
		st.foreign.ids["topic"][topic.ID] = true
	}
	for _, feed := range choices.Feeds {
		st.foreign.ids["source"][feed.ID] = true
	}
	types, _ := f.contentTypesOf(t, lib.token)
	for _, row := range types {
		st.contentTypes[key(row)] = row
	}

	resp, archive := f.exportOf(t, lib.token)
	st.parts["export: Content-Disposition"] = resp.Header.Get("Content-Disposition")
	for _, name := range archive.names() {
		st.parts["export: "+name] = normalisedEntry(name, archive.read(t, name))
	}
	return st
}

// storyID is the id of the event of the edition of day of the owner of token (sweepLibrary gives
// each edition one event, in the tech watch).
func (s *sweep) storyID(t *testing.T, token, day string) int64 {
	t.Helper()
	body, _ := wantBody[struct {
		Tech []struct {
			ID int64 `json:"id"`
		} `json:"tech"`
	}](t, s.f.get(t, "/api/editions/"+day, token), "Edition")
	if len(body.Tech) != 1 {
		t.Fatalf("the edition of %s holds %d events of the tech watch, want 1", day, len(body.Tech))
	}
	return body.Tech[0].ID
}

// readOK sends GET path for the owner of token, checks its status and returns its body.
func (s *sweep) readOK(t *testing.T, path, token string, status int) []byte {
	t.Helper()
	resp := s.f.get(t, path, token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("GET %s: %v", path, err)
	}
	if resp.StatusCode != status {
		t.Fatalf("reading the state, GET %s: status %d, want %d; %s", path, resp.StatusCode, status, raw)
	}
	return raw
}

// normalisedItems are items without the type and the updated_at of those of a shared type the
// sweep renames, accepts or merges: changes of every user's (ADR-0022).
func normalisedItems(items []map[string]any) []map[string]any {
	for _, item := range items {
		if key, ok := item["content_type"].(string); ok && sharedTypes[key] {
			delete(item, "content_type")
			delete(item, "updated_at")
		}
		if nested, ok := item["items"].([]any); ok {
			for _, child := range nested {
				if row, ok := child.(map[string]any); ok {
					normalisedItems([]map[string]any{row})
				}
			}
		}
	}
	return items
}

// normalisedBody is a JSON body normalised as normalisedItems does: an item, or a document with
// an items array.
func normalisedBody(t *testing.T, raw []byte) string {
	t.Helper()
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return string(raw)
	}
	normalisedItems([]map[string]any{doc})
	return canonical(t, doc)
}

// normalisedEntry is an entry of the export without the lines of its front matter that name one
// of sharedTypes, by key or by name: a shared type's name and key change for every user
// (ADR-0022). Any other type line stays compared.
func normalisedEntry(name, content string) string {
	if !strings.HasSuffix(name, ".md") {
		return content
	}
	shared := map[string]bool{}
	for key, typeName := range sharedTypeNames {
		shared[key], shared[typeName] = true, true
	}
	lines := strings.Split(content, "\n")
	return strings.Join(slices.DeleteFunc(lines, func(line string) bool {
		value, ok := strings.CutPrefix(line, "type: ")
		if !ok {
			value, ok = strings.CutPrefix(line, "type_key: ")
		}
		var decoded string
		return ok && json.Unmarshal([]byte(value), &decoded) == nil && shared[decoded]
	}), "\n")
}

func sortedRows(rows []map[string]any) []map[string]any {
	sort.SliceStable(rows, func(i, j int) bool { return key(rows[i]) < key(rows[j]) })
	return rows
}

func canonical(t *testing.T, v any) string {
	t.Helper()
	return string(canonicalBytes(t, v))
}

func canonicalBytes(t *testing.T, v any) []byte {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// diff lists the parts of st that after does not answer the same, with both versions.
func (st sweepState) diff(after sweepState) []string {
	names := map[string]bool{}
	for name := range st.parts {
		names[name] = true
	}
	for name := range after.parts {
		names[name] = true
	}
	var out []string
	for _, name := range slices.Sorted(func(yield func(string) bool) {
		for name := range names {
			if !yield(name) {
				return
			}
		}
	}) {
		if st.parts[name] != after.parts[name] {
			out = append(out, fmt.Sprintf("%s:\n\t\tbefore %.400s\n\t\tafter  %.400s", name, st.parts[name], after.parts[name]))
		}
	}
	return out
}

// TestIsolationSweep sweeps every operation of the contract with two users (user-isolation,
// E4-12, RG-90, RG-12, ADR-0022).
func TestIsolationSweep(t *testing.T) {
	t.Parallel()
	operations := contractOperations(t)

	t.Run("Every operation of the contract is swept", func(t *testing.T) {
		t.Run("The sweep covers every operation of the contract", func(t *testing.T) {
			missing, unknown, twice := sweepCoverage(operations, sweepEntries)
			if len(missing) != 0 {
				t.Errorf("operations of the contract without entry in sweepEntries: %v", missing)
			}
			if len(unknown) != 0 {
				t.Errorf("entries of sweepEntries for no operation of the contract: %v", unknown)
			}
			if len(twice) != 0 {
				t.Errorf("operations with more than one entry: %v", twice)
			}
			if len(operations) < 26 {
				t.Errorf("%d operations read from the contract, want the 26 of V1 at least", len(operations))
			}
		})

		t.Run("An operation without its entry fails the sweep", func(t *testing.T) {
			partial := slices.DeleteFunc(slices.Clone(sweepEntries), func(e sweepEntry) bool { return e.op == "getStats" })
			missing, unknown, twice := sweepCoverage(operations, partial)
			if !slices.Equal(missing, []string{"getStats"}) || len(unknown) != 0 || len(twice) != 0 {
				t.Errorf("coverage without getStats: missing %v, unknown %v, twice %v; want getStats missing alone", missing, unknown, twice)
			}
			_, unknown, _ = sweepCoverage(operations, append(slices.Clone(sweepEntries), sweepEntry{op: "removedOperation"}))
			if !slices.Equal(unknown, []string{"removedOperation"}) {
				t.Errorf("coverage with an entry of no operation: unknown %v, want removedOperation", unknown)
			}
		})
	})

	for _, reversed := range []bool{false, true} {
		user := ownerMarker
		if reversed {
			user = secondMarker
		}
		t.Run("as "+user, func(t *testing.T) {
			t.Parallel()
			sweepScenarios(t, operations, reversed)
		})
	}
}

// sweepScenarios runs the sweep in one direction and checks the scenarios of the three
// requirements about the users' data.
func sweepScenarios(t *testing.T, operations map[string]contractRoute, reversed bool) {
	t.Helper()
	s := newSweep(t, reversed)
	s.run(t, sweepEntries, operations)
	for _, call := range s.misrouted {
		t.Errorf("a call that is no request of its operation: %s", call)
	}

	t.Run("No answer to a user reveals another user's data", func(t *testing.T) {
		t.Run("Reads with the user's own identifiers reveal nothing of the other user", func(t *testing.T) {
			ops := map[string]bool{}
			for _, a := range s.answers {
				if a.call.foreign {
					continue
				}
				ops[a.op] = true
				if problem := a.unexpected(); problem != "" {
					t.Errorf("%s, %s: %s", a.op, a.call.what, problem)
				}
				for _, leak := range s.foreign.leaks(t, a.op, a.path, a.header, a.body) {
					t.Errorf("%s, %s: %s", a.op, a.call.what, leak)
				}
			}
			if len(ops) != len(sweepEntries) {
				t.Errorf("%d operations called with the user's own identifiers, want %d", len(ops), len(sweepEntries))
			}
			// The user's own state did not change while the other user's library was written: no
			// count, cost, date or list of theirs reaches the user.
			for _, change := range s.ownChanges {
				t.Errorf("the other user's library changed the user's state: %s", change)
			}
			// The check finds the other user's data where it is, by value and by numeric id of a
			// category and of a tag: it would not pass blind.
			var blind []string
			for _, page := range s.before.syncBodies {
				blind = append(blind, s.foreign.leaks(t, "syncChanges", "", http.Header{"Content-Type": {"application/json; charset=utf-8"}}, page)...)
			}
			blind = append(blind, s.foreign.leaks(t, "getNewsChoices", "", http.Header{"Content-Type": {"application/json"}}, s.before.choices)...)
			for _, want := range []string{"the other user's marker", "the other user's category", "the other user's tag", "the other user's topic", "the other user's source"} {
				if !slices.ContainsFunc(blind, func(leak string) bool { return strings.Contains(leak, want) }) {
					t.Errorf("the leak check misses %s in the other user's own answers: it would prove nothing", want)
				}
			}
			for _, what := range []string{
				"every item", "a full sync", "the review", "the edition", "the shopping list", "the categories", "the tags",
				"the choices of the watch", "the user's follow",
			} {
				holds := false
				for _, a := range s.answers {
					holds = holds || (a.call.what == what && bytes.Contains(a.body, []byte(s.user.marker)))
				}
				if !holds {
					t.Errorf("%s does not hold the user's own marker: the sweep would prove nothing", what)
				}
			}
		})

		t.Run("The other user's identifiers are unknown to the user", func(t *testing.T) {
			swept := map[string]bool{}
			for _, a := range s.answers {
				if !a.call.foreign {
					continue
				}
				swept[a.op] = true
				if problem := a.unexpected(); problem != "" {
					t.Errorf("%s, %s: %s", a.op, a.call.what, problem)
				}
				if a.status != a.unknownStatus || answered(t, a.body) != answered(t, a.unknownBody) {
					t.Errorf("%s, %s: answers %d %s, but an unknown identifier %d %s", a.op, a.call.what,
						a.status, a.body, a.unknownStatus, a.unknownBody)
				}
				for _, leak := range s.foreign.leaks(t, a.op, a.path, a.header, a.body) {
					t.Errorf("%s, %s: %s", a.op, a.call.what, leak)
				}
			}
			// Every operation whose path takes an identifier of a user's data, and every one whose
			// body or query refers to a category, a tag, a topic, a source or a line of the list, is called
			// with the other user's.
			want := map[string]bool{
				"listItems": true, "updateItem": true, "createCategory": true, "arrangeCategories": true, "changeShoppingList": true,
				"followTopic": true, "addFeed": true, "followEvent": true,
			}
			for op, route := range operations {
				for _, param := range []string{"{item_id}", "{asset_id}", "{category_id}", "{tag_id}", "{date}", "{topic_id}", "{feed_id}", "{follow_id}"} {
					if strings.Contains(route.path, param) {
						want[op] = true
					}
				}
			}
			for op := range want {
				if !swept[op] {
					t.Errorf("%s is never called with an identifier of the other user", op)
				}
			}
		})

		t.Run("The export holds nothing of the other user", func(t *testing.T) {
			a := s.answerOf(t, "the export")
			if a.status != http.StatusOK {
				t.Fatalf("the export: status %d, %s", a.status, a.body)
			}
			archive := openArchive(t, a.body)
			ownImage := false
			for _, name := range archive.names() {
				content := archive.read(t, name)
				for _, value := range []string{s.other.marker, s.other.secret} {
					if strings.Contains(name, value) || strings.Contains(content, value) {
						t.Errorf("the entry %s holds %s", name, value)
					}
				}
				if strings.Contains(content, string(s.other.imageBytes)) {
					t.Errorf("the entry %s holds the other user's image bytes", name)
				}
				ownImage = ownImage || content == string(s.user.imageBytes)
			}
			for _, leak := range s.foreign.leaks(t, a.op, a.path, a.header, a.body) {
				t.Errorf("the export: %s", leak)
			}
			if !ownImage || len(archive.holding(t, s.user.marker)) == 0 {
				t.Errorf("the archive misses the user's own image or marker: %v", archive.names())
			}
		})
	})

	t.Run("No operation of a user changes another user's data", func(t *testing.T) {
		t.Run("The other user's state is unchanged after every operation", func(t *testing.T) {
			for _, change := range s.changes {
				t.Error(change)
			}
			for _, diff := range s.before.diff(s.after) {
				t.Errorf("the other user's state changed during the sweep: %s", diff)
			}
			// The state reader sees a change of the other user's own: it would not pass blind.
			capturedItem(t, s.f.patchItem(t, s.other.token, s.other.link, `{"annotations": "changée"}`), http.StatusOK)
			changed := s.stateOf(t, s.other)
			if len(s.before.diff(changed)) == 0 {
				t.Error("the state reader misses a change of the other user's link: it would prove nothing")
			}
			wantBody[editionHead](t, s.f.do(t, http.MethodPut, "/api/editions/"+sweepEditionDay+"/read", s.other.token, "", ""), "EditionHead")
			if diff := changed.diff(s.stateOf(t, s.other)); len(diff) != 2 {
				t.Errorf("the state reader sees %v once the other user read their edition, want it in the list and in the edition", diff)
			}
		})

		t.Run("the sweep moved and merged on every level", func(t *testing.T) {
			// Without it, the two checks above would prove nothing of a deep tree.
			listed, _ := s.f.categoriesOf(t, s.user.token)
			u := s.user
			for id, parent := range map[int64]int64{u.sub: u.root, u.third: u.sub, u.fourth: u.third} {
				assertMembers(t, row(t, listed, idKey(id)), map[string]any{"parent_id": float64(parent)})
			}
			for _, id := range []int64{u.branch, u.branchSub, u.branchThird} {
				if slices.Contains(keys(listed), idKey(id)) {
					t.Errorf("the category %d of the merged branch is still listed", id)
				}
			}
			if item := s.f.storedItem(t, u.userID, u.privateFailed); item.CategoryID == nil || *item.CategoryID != u.third {
				t.Errorf("the item of the branch is in %v, want in the third level (%d)", item.CategoryID, u.third)
			}
		})

		t.Run("A capture of the same link creates the user's own item", func(t *testing.T) {
			idOfAnswer := func(a sweepAnswer) string {
				var item map[string]any
				if err := json.Unmarshal(a.body, &item); err != nil {
					t.Fatalf("%s: %v", a.call.what, err)
				}
				id, _ := item["id"].(string)
				return id
			}
			first, again, client := s.answerOf(t, sweepSameLink), s.answerOf(t, sweepSameLinkAgain), s.answerOf(t, sweepOtherClientID)
			if first.status != http.StatusCreated || idOfAnswer(first) == s.other.sameLink {
				t.Errorf("the other user's link captured by the user: status %d, item %s; want 201 and a new item",
					first.status, idOfAnswer(first))
			}
			if again.status != http.StatusOK || idOfAnswer(again) != idOfAnswer(first) {
				t.Errorf("the same link again: status %d, item %s; want 200 and the user's item %s",
					again.status, idOfAnswer(again), idOfAnswer(first))
			}
			if client.status != http.StatusCreated || idOfAnswer(client) == s.other.privateNote {
				t.Errorf("the other user's client id: status %d, item %s; want 201 and a new item", client.status, idOfAnswer(client))
			}
			for _, id := range []string{s.other.sameLink, s.other.privateNote} {
				if part := "item " + id; s.before.parts[part] != s.after.parts[part] {
					t.Errorf("the other user's item %s changed:\n%s\n%s", id, s.before.parts[part], s.after.parts[part])
				}
			}
		})

		t.Run("Shared content types reveal no item of the other user", func(t *testing.T) {
			count := func(what string, rows map[string]map[string]any, key string, want float64) {
				t.Helper()
				if got := rows[key]["item_count"]; got != want {
					t.Errorf("%s: %s counts %v items, want %v", what, key, got, want)
				}
			}
			byKey := func(a sweepAnswer) map[string]map[string]any {
				var list struct {
					ContentTypes []map[string]any `json:"content_types"`
				}
				if err := json.Unmarshal(a.body, &list); err != nil {
					t.Fatalf("%s: %v", a.call.what, err)
				}
				rows := map[string]map[string]any{}
				for _, row := range list.ContentTypes {
					rows[key(row)] = row
				}
				return rows
			}
			listed := byKey(s.answerOf(t, "the content types"))
			count("the user's list", listed, otherType, 0)
			count("the user's list", listed, otherNamedType, 0)
			count("the user's list", listed, userType, 1)
			count("the other user's list", s.before.contentTypes, otherType, 1)
			count("the other user's list", s.before.contentTypes, userType, 0)
			for what, want := range map[string]struct {
				key   string
				count float64
			}{sweepRenamedType: {otherNamedType, 0}, sweepAcceptedType: {userType, 1}, sweepMergedType: {userType, 1}} {
				a := s.answerOf(t, what)
				var answer map[string]any
				if err := json.Unmarshal(a.body, &answer); err != nil || a.status != http.StatusOK {
					t.Fatalf("%s: status %d, %s", what, a.status, a.body)
				}
				count(what, map[string]map[string]any{key(answer): answer}, want.key, want.count)
			}
			// The user sees no item of otherNamedType: the refusal to delete it says no more.
			if a := s.answerOf(t, sweepRefusedDeletion); a.status != http.StatusConflict {
				t.Errorf("%s: status %d, want 409", a.call.what, a.status)
			}
			// The merge moved the other user's item, which the user's counts leave out.
			after, _ := s.f.contentTypesOf(t, s.user.token)
			afterByKey := map[string]map[string]any{}
			for _, row := range after {
				afterByKey[key(row)] = row
			}
			count("the user's list after the merge", afterByKey, userType, 1)
			count("the other user's list after the merge", s.after.contentTypes, userType, 1)
			if typeKey := s.f.typeOf(t, s.other.userID, s.other.analysed); typeKey != userType {
				t.Errorf("the other user's item is of type %q after the merge, want %s", typeKey, userType)
			}
			for _, a := range s.answers {
				if !strings.HasSuffix(a.op, "ContentType") && a.op != "listContentTypes" {
					continue
				}
				for _, leak := range s.foreign.leaks(t, a.op, a.path, a.header, a.body) {
					t.Errorf("%s: %s", a.call.what, leak)
				}
			}
		})
	})

	t.Run("The sweep sends nothing to the AI for a private item", func(t *testing.T) {
		t.Run("The sweep sends no private item and nothing of the other user to the AI", func(t *testing.T) {
			bodies := s.f.ai.MessageBodies()
			for _, b := range s.f.ai.Bodies() {
				bodies = append(bodies, b.Raw)
			}
			if len(bodies) != 1 || !bytes.Contains(bodies[0], []byte(s.user.marker)) {
				t.Fatalf("%d bodies sent to the AI, want the one of the user's extracted item, holding their marker", len(bodies))
			}
			forbidden := []foreignValue{
				{"the other user's marker", s.other.marker},
				{"the other user's secret", s.other.secret},
				{"the user's secret", s.user.secret},
			}
			for _, lib := range []*userLibrary{s.user, s.other} {
				for _, id := range lib.private() {
					forbidden = append(forbidden, foreignValue{"a private item " + id, id})
				}
			}
			for _, it := range s.other.items() {
				forbidden = append(forbidden, foreignValue{"the other user's " + it.name, it.id})
			}
			for _, value := range forbidden {
				if bytes.Contains(bodies[0], []byte(value.value)) {
					t.Errorf("the body sent to the AI holds %s", value.name)
				}
			}
		})
	})
}
