package httpapi_test

import (
	"encoding/json"
	"io"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/related-items/specs: what a client sees of the links
// between two items (E9-11, RG-144), one subtest per scenario, named after it, grouped by requirement.
// The links are written by the store function of the pipeline (storetest.Relate).

const addsBackup = "Donne la commande de sauvegarde."

// linkBody is a RelatedItem of the contract as the client reads it.
type linkBody struct {
	ItemID   string `json:"item_id"`
	Relation string `json:"relation"`
	Adds     string `json:"adds"`
}

// linksOf reads the links of an item of the owner of token: its detail matches the contract.
func (f fixture) linksOf(t *testing.T, token, id string) []linkBody {
	t.Helper()
	raw, _ := capturedItem(t, f.get(t, "/api/items/"+id, token), http.StatusOK)
	wantItemSchema(t, raw)
	return linksIn(t, raw)
}

// linksIn reads the links of an answered item, whose array is never missing nor null.
func linksIn(t *testing.T, raw []byte) []linkBody {
	t.Helper()
	var item struct {
		Related *[]linkBody `json:"related"`
	}
	if err := json.Unmarshal(raw, &item); err != nil {
		t.Fatalf("decode item: %v", err)
	}
	if item.Related == nil {
		t.Fatalf("related is missing or null: %s", raw)
	}
	return *item.Related
}

func (f fixture) wantLinks(t *testing.T, id string, want ...linkBody) {
	t.Helper()
	if got := f.linksOf(t, testToken, id); !slices.Equal(got, want) {
		t.Errorf("links of %s = %+v, want %+v", id, got, want)
	}
}

// linkedItems are two analysed items of the owner linked by adds, the one captured first first.
func (f fixture) linkedItems(t *testing.T, adds string) (older, newer string) {
	t.Helper()
	f.clock.Advance(time.Minute)
	older = f.analysedLink(t, "installer-orane")
	f.clock.Advance(time.Minute)
	newer = f.analysedLink(t, "orane-sur-un-nas")
	f.clock.Advance(time.Minute)
	storetest.Relate(t, f.store, f.userID, older, newer, adds)
	return older, newer
}

func (f fixture) removeLink(t *testing.T, token, id, other string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodDelete, "/api/items/"+id+"/related/"+other, token, "", "")
}

// linkRemoved removes a link of the owner and checks its empty 204.
func (f fixture) linkRemoved(t *testing.T, id, other string) {
	t.Helper()
	resp := f.removeLink(t, testToken, id, other)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("DELETE of a link: status %d, body %q; want an empty 204", resp.StatusCode, raw)
	}
}

// broughtBy are the items of the sync of the owner since token, with their links.
func (f fixture) broughtBy(t *testing.T, token string) map[string][]linkBody {
	t.Helper()
	brought := map[string][]linkBody{}
	for _, item := range all(f.syncPages(t, testToken, params("sync_token", token))).Items {
		raw, err := json.Marshal(item)
		if err != nil {
			t.Fatal(err)
		}
		brought[key(item)] = linksIn(t, raw)
	}
	return brought
}

func wantBrought(t *testing.T, got, want map[string][]linkBody) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("the sync brings %+v, want %+v", got, want)
	}
}

func TestLinksOfAnItem(t *testing.T) {
	t.Parallel()
	t.Run("The detail of an item carries its links", func(t *testing.T) {
		t.Run("Each side of a link is answered", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(time.Date(2026, 3, 12, 9, 0, 0, 0, time.UTC))
			march := f.analysedLink(t, "installer-orane")
			f.clock.Set(time.Date(2026, 12, 3, 9, 0, 0, 0, time.UTC))
			december := f.analysedLink(t, "orane-sur-un-nas")
			storetest.Relate(t, f.store, f.userID, march, december, addsBackup)
			f.wantLinks(t, march, linkBody{december, "completed_by", addsBackup})
			f.wantLinks(t, december, linkBody{march, "completes", addsBackup})
		})

		t.Run("The links come in a fixed order", func(t *testing.T) {
			f := newFixture(t)
			var ids []string
			for _, name := range []string{"a", "b", "c", "d"} {
				f.clock.Advance(time.Minute)
				ids = append(ids, f.analysedLink(t, "orane-"+name))
			}
			for _, other := range []int{2, 0, 3} {
				storetest.Relate(t, f.store, f.userID, ids[1], ids[other], "Apporte "+ids[other]+".")
			}
			f.wantLinks(t, ids[1],
				linkBody{ids[3], "completed_by", "Apporte " + ids[3] + "."},
				linkBody{ids[2], "completed_by", "Apporte " + ids[2] + "."},
				linkBody{ids[0], "completes", "Apporte " + ids[0] + "."})
		})

		t.Run("An item without link answers an empty list", func(t *testing.T) {
			f := newFixture(t)
			raw, item := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/seul"}`), http.StatusCreated)
			wantItemSchema(t, raw)
			if got := linksIn(t, raw); len(got) != 0 {
				t.Errorf("links of a capture = %+v, want none", got)
			}
			f.wantLinks(t, key(item))
		})

		t.Run("The lists do not carry the links", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			list := f.list(t, "")
			wantIDs(t, "items", list.IDs, newer, older)
			for _, entry := range append(list.Entries, f.review(t, testToken).Items...) {
				if _, present := entry["related"]; present {
					t.Errorf("the entry of %v has a related member", entry["id"])
				}
			}
			if strings.Contains(string(list.Raw), addsBackup) {
				t.Errorf("the list holds the sentence of a link: %s", list.Raw)
			}
		})
	})

	t.Run("The sentence of a link is not searched", func(t *testing.T) {
		t.Run("A word of a sentence finds nothing", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, "Donne la recette zanzibar.")
			// Their revision advanced and a later write of both leave the index as it was.
			f.patchOK(t, older, `{"is_pinned": true}`)
			f.patchOK(t, newer, `{"annotations": "à relire"}`)
			if got := f.search(t, "zanzibar").IDs; len(got) != 0 {
				t.Errorf("search = %v, want no item", got)
			}
		})
	})

	t.Run("A link brings its two items again", func(t *testing.T) {
		t.Run("A new link comes with the next sync", func(t *testing.T) {
			f := newFixture(t)
			older := f.analysedLink(t, "installer-orane")
			f.clock.Advance(20 * day)
			newer := f.analysedLink(t, "orane-sur-un-nas")
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			storetest.Relate(t, f.store, f.userID, older, newer, addsBackup)
			wantBrought(t, f.broughtBy(t, token), map[string][]linkBody{
				older: {{newer, "completed_by", addsBackup}},
				newer: {{older, "completes", addsBackup}},
			})
		})
	})

	t.Run("A link rewrites neither of its items", func(t *testing.T) {
		t.Run("The older item stays read, at its place", func(t *testing.T) {
			f := newFixture(t)
			older := f.analysedLink(t, "installer-orane")
			f.clock.Advance(time.Minute)
			f.progressOK(t, older, `{"read_progress": 0.75, "read_status": "read"}`)
			f.completed(t, doneBody(*f.review(t, testToken).ReviewedUntil))
			f.clock.Advance(time.Hour)
			newer := f.analysedLink(t, "orane-sur-un-nas")
			before := f.itemJSON(t, older)
			f.clock.Advance(time.Minute)
			storetest.Relate(t, f.store, f.userID, older, newer, addsBackup)
			after := f.itemJSON(t, older)
			if before["read_status"] != "read" || before["read_progress"] != 0.75 {
				t.Fatalf("item %+v, want it read with its position before the link", before)
			}
			if before["updated_at"] == after["updated_at"] {
				t.Error("updated_at did not move, want the link to bring the item")
			}
			for _, member := range []string{"related", "updated_at"} {
				delete(before, member)
				delete(after, member)
			}
			if !reflect.DeepEqual(before, after) {
				t.Errorf("item\n%+v, want nothing changed but its links:\n%+v", after, before)
			}
			wantIDs(t, "items to review", keys(f.review(t, testToken).Items), newer)
			wantIDs(t, "items to read", f.list(t, "read_status=to_read").IDs, newer)
		})

		t.Run("Reorganising the library leaves the links", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			outils := f.category(t, f.userID, "Outils fictifs", nil)
			f.patchOK(t, older, members{"category_id": outils}.json(t))
			f.merged(t, outils, f.categoryID(t, "Dev"))
			f.patchOK(t, older, `{"content_type": "resource", "tags": ["orane"]}`)
			f.patchOK(t, newer, `{"content_type": "tutorial", "tags": ["nas"]}`)
			f.wantLinks(t, older, linkBody{newer, "completed_by", addsBackup})
			f.wantLinks(t, newer, linkBody{older, "completes", addsBackup})
		})
	})
}

func TestRemoveRelatedItem(t *testing.T) {
	t.Parallel()
	t.Run("The user removes a link for good", func(t *testing.T) {
		t.Run("A removed link leaves both items", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.linkRemoved(t, newer, older)
			f.wantLinks(t, older)
			f.wantLinks(t, newer)
			wantBrought(t, f.broughtBy(t, token), map[string][]linkBody{older: {}, newer: {}})
		})

		t.Run("A removal sent twice", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			f.linkRemoved(t, older, newer)
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.linkRemoved(t, older, newer)
			f.linkRemoved(t, newer, older)
			wantBrought(t, f.broughtBy(t, token), map[string][]linkBody{})
		})

		t.Run("A link that a new analysis had undone is still removed for good", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			storetest.Relate(t, f.store, f.userID, older, newer, "") // the answer of the comparison that followed
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.linkRemoved(t, older, newer)
			wantBrought(t, f.broughtBy(t, token), map[string][]linkBody{})
			if pairs := storetest.Relations(t, f.dbPath, f.userID); len(pairs) != 1 || pairs[0].State != store.RelationRemoved {
				t.Errorf("relations %+v, want the pair removed", pairs)
			}
		})

		t.Run("A link that the privacy of an item had undone is still removed for good", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			f.patchOK(t, newer, `{"is_private": true}`)
			f.linkRemoved(t, older, newer)
			f.patchOK(t, newer, `{"is_private": false}`)
			if pairs := storetest.Relations(t, f.dbPath, f.userID); len(pairs) != 1 || pairs[0].State != store.RelationRemoved {
				t.Errorf("relations %+v, want the pair removed", pairs)
			}
		})

		t.Run("Two items never compared answer 404", func(t *testing.T) {
			f := newFixture(t)
			var ids []string
			for _, name := range []string{"a", "b", "c"} {
				f.clock.Advance(time.Minute)
				ids = append(ids, f.analysedLink(t, "orane-"+name))
			}
			storetest.Relate(t, f.store, f.userID, ids[0], ids[1], "")
			before := storetest.Relations(t, f.dbPath, f.userID)
			for _, pair := range [][2]string{{ids[0], ids[2]}, {ids[2], ids[1]}, {ids[0], ids[0]}} {
				assertProblemType(t, f.removeLink(t, testToken, pair[0], pair[1]), http.StatusNotFound, blankType)
			}
			if after := storetest.Relations(t, f.dbPath, f.userID); !reflect.DeepEqual(before, after) {
				t.Errorf("relations %+v, want them unchanged: %+v", after, before)
			}
		})

		t.Run("A removal does not reach another user's items", func(t *testing.T) {
			f := newFixture(t)
			mine := f.analysedLink(t, "installer-orane")
			theirs := f
			theirs.userID = f.otherID
			older, newer := theirs.linkedItems(t, addsBackup)
			before := storetest.Relations(t, f.dbPath, f.otherID)
			for _, pair := range [][2]string{
				{older, newer}, {newer, older}, {mine, newer}, {unknownItemID, older}, {unknownItemID, "pas-un-identifiant"}, {mine, "%3F"},
			} {
				assertProblemType(t, f.removeLink(t, testToken, pair[0], pair[1]), http.StatusNotFound, blankType)
			}
			if after := storetest.Relations(t, f.dbPath, f.otherID); !reflect.DeepEqual(before, after) {
				t.Errorf("relations of the other user %+v, want them unchanged: %+v", after, before)
			}
			if got, want := f.linksOf(t, otherToken, older), []linkBody{{newer, "completed_by", addsBackup}}; !slices.Equal(got, want) {
				t.Errorf("links of the other user's item = %+v, want %+v", got, want)
			}
		})

		t.Run("A removal without token is refused", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			assertProblem(t, f.removeLink(t, "", older, newer), http.StatusUnauthorized)
			f.wantLinks(t, older, linkBody{newer, "completed_by", addsBackup})
		})

		t.Run("the logs of a removal hold no word of the sentence", func(t *testing.T) {
			f := newFixture(t)
			f.logLevel.Set(-4)
			older, newer := f.linkedItems(t, "Donne la recette zanzibar.")
			f.linkRemoved(t, older, newer)
			if logs := f.logs.String(); strings.Contains(logs, "zanzibar") || !strings.Contains(logs, older) {
				t.Errorf("logs %s, want the ids of the items and nothing of the link", logs)
			}
		})
	})
}

func TestLinksOfWithdrawnItems(t *testing.T) {
	t.Parallel()
	t.Run("Making an item private removes its links", func(t *testing.T) {
		t.Run("A link disappears when one item becomes private", func(t *testing.T) {
			for _, side := range []string{"older", "newer"} {
				f := newFixture(t)
				older, newer := f.linkedItems(t, addsBackup)
				_, token := f.fullSync(t)
				f.clock.Advance(time.Minute)
				f.private(t, map[string]string{"older": older, "newer": newer}[side], true)
				f.wantLinks(t, older)
				f.wantLinks(t, newer)
				wantBrought(t, f.broughtBy(t, token), map[string][]linkBody{older: {}, newer: {}})
			}
		})

		t.Run("Sharing a linked item again as private removes its links", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, addsBackup)
			_, item := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/installer-orane", "is_private": true}`), http.StatusOK)
			assertMembers(t, item, map[string]any{"id": older, "is_private": true})
			f.wantLinks(t, older)
			f.wantLinks(t, newer)
		})
	})

	t.Run("Deleting an item removes its links", func(t *testing.T) {
		t.Run("A link goes with a deleted item", func(t *testing.T) {
			f := newFixture(t)
			older, newer := f.linkedItems(t, "Donne la recette zanzibar.")
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.deleted(t, newer)
			f.wantLinks(t, older)
			wantBrought(t, f.broughtBy(t, token), map[string][]linkBody{older: {}})
			if got := storetest.Relations(t, f.dbPath, f.userID); len(got) != 0 {
				t.Errorf("relations %+v, want none: the sentence is gone", got)
			}
		})
	})
}

func TestExportOfLinks(t *testing.T) {
	t.Parallel()
	t.Run("An item's file follows a fixed order", func(t *testing.T) {
		// titledSeed is an analysed item with a fiche and annotations.
		titledSeed := func(title string) seed {
			return seed{title: title, extracted: "contenu", analysed: true, typeKey: "tip", fiche: tipFiche, annotations: ptrTo("Mes annotations")}
		}

		t.Run("The links of an item are between its fiche and its annotations", func(t *testing.T) {
			f := newExportFixture(t)
			older := f.seed(t, f.userID, titledSeed("Installer Orane"))
			newer := f.seed(t, f.userID, titledSeed("Orane sur un NAS"))
			storetest.Relate(t, f.store, f.userID, older.id, newer.id, addsBackup)
			a := f.export(t)
			for id, relation := range map[string]string{older.id: "Complétée par « Orane sur un NAS »", newer.id: "Complète « Installer Orane »"} {
				_, body := a.fileOf(t, id)
				want := "\n1. Faire ceci.\n\n## Dans tes autres fiches\n\nLien trouvé et phrase écrite par l'IA\n\n" +
					addsBackup + "\n\n" + relation + "\n\n## Annotations\n\nMes annotations\n"
				if !strings.HasSuffix(body, want) {
					t.Errorf("the file does not end with the fiche, %q:\n%s", want, body)
				}
			}
		})

		t.Run("two links are said to be several, the one captured last first", func(t *testing.T) {
			f := newExportFixture(t)
			var ids []string
			for _, title := range []string{"Installer Orane", "Orane sur un NAS", "Orane 9 arrive"} {
				ids = append(ids, f.seed(t, f.userID, titledSeed(title)).id)
			}
			storetest.Relate(t, f.store, f.userID, ids[1], ids[0], "Donne le port.")
			storetest.Relate(t, f.store, f.userID, ids[1], ids[2], "Donne le prix.")
			_, body := f.export(t).fileOf(t, ids[1])
			wantContains(t, body, "\n## Dans tes autres fiches\n\nLiens trouvés et phrases écrites par l'IA\n\n"+
				"Donne le prix.\n\nComplétée par « Orane 9 arrive »\n\nDonne le port.\n\nComplète « Installer Orane »\n\n## Annotations\n")
		})

		t.Run("The title of a link cannot break the file", func(t *testing.T) {
			f := newExportFixture(t)
			older := f.seed(t, f.userID, titledSeed("Installer Orane"))
			newer := f.seed(t, f.userID, titledSeed("Orane\n# *Tout* [lire](x) ```"))
			storetest.Relate(t, f.store, f.userID, older.id, newer.id, "Donne `go run` et *tout* le [reste].")
			_, body := f.export(t).fileOf(t, older.id)
			wantContains(t, body,
				"\nDonne `go run` et \\*tout\\* le \\[reste\\].\n",
				"\nComplétée par « Orane # \\*Tout\\* \\[lire\\](x) \\`\\`\\` »\n",
				"\n\n## Annotations\n\nMes annotations\n")
		})

		t.Run("an item without link has no heading, a private one among them", func(t *testing.T) {
			f := newExportFixture(t)
			older := f.seed(t, f.userID, titledSeed("Installer Orane"))
			newer := f.seed(t, f.userID, titledSeed("Orane sur un NAS"))
			third := f.seed(t, f.userID, titledSeed("Orane 9 arrive"))
			storetest.Relate(t, f.store, f.userID, older.id, newer.id, addsBackup)
			storetest.Relate(t, f.store, f.userID, older.id, third.id, "")
			f.private(t, newer.id, true)
			a := f.export(t)
			if !a.hasItem(t, newer.id) {
				t.Error("the private item is not in the archive")
			}
			if found := append(a.holding(t, "Dans tes autres fiches"), a.holding(t, addsBackup)...); len(found) != 0 {
				t.Errorf("entries %v hold a link, want none", found)
			}
		})
	})
}
