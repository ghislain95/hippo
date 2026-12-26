package httpapi_test

import (
	"encoding/json"
	"net/http"
	"os"
	"sort"
	"strings"
	"testing"
)

const bundledContract = "../../../api/openapi.bundled.gen.json"

// requestBodies holds one valid JSON body per operation whose request body is required. A new
// operation with a required body and no entry here fails the test, so that it gets a case.
var requestBodies = map[string]string{
	"createContentType": `{"name": "Évènement"}`,
	"updateContentType": `{"name": "Évènement"}`,
	"mergeContentType":  `{"target_key": "note"}`,
	"updateTag":         `{"name": "go"}`,
	"mergeTag":          `{"target_id": 2}`,
}

// pathValues gives a value of the right type to every path parameter of the contract.
var pathValues = map[string]string{
	"{item_id}":     "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E",
	"{other_id}":    "01JB8Z6Q4M1X2Y3Z4A5B6C7D8H",
	"{kind}":        "web",
	"{asset_id}":    "01JB8Z6Q4M1X2Y3Z4A5B6C7D8F",
	"{category_id}": "1",
	"{tag_id}":      "1",
	"{type_key}":    "recipe",
	"{date}":        "2026-12-16",
	"{follow_id}":   "01JB8Z6Q4M1X2Y3Z4A5B6C7D8G",
	"{story_id}":    "1",
}

// implementedOperations answer for real: the sweep skips them.
var implementedOperations = map[string]bool{
	"getHealth":   true,
	"createItem":  true, // capture-link (E2-01), capture-image (E2-04)
	"getAsset":    true, // capture-image (E2-04)
	"listItems":   true, // read-api (E4-01)
	"getItem":     true, // read-api (E4-02)
	"syncChanges": true, // read-api (E4-09)
	"analyzeItem": true, // analyze-and-retry (E3-06)
	"retryItem":   true, // analyze-and-retry (E3-07)
	// link-preview (E7-07)
	"putSharePreview": true,
	"updateItem":      true, // mark-private (E2-07), edit-and-delete (E4-03)
	// edit-and-delete (E4-04, E4-05)
	"updateReadingProgress": true,
	"deleteItem":            true,
	"removeRelatedItem":     true, // related-items (E9-11)
	// morning-review (E4-06)
	"getReview":      true,
	"completeReview": true,
	// news-today (E8-03)
	"listEditions":    true,
	"getEdition":      true,
	"markEditionRead": true,
	// edition-redesign (E8-07)
	"markEditionStory":   true,
	"getEditionGestures": true,
	"setEditionGestures": true,
	// reading-gestures (E9-07)
	"getItemGestures": true,
	"setItemGestures": true,
	// shopping-list (E7-05)
	"getShoppingList":    true,
	"changeShoppingList": true,
	// news-follow (E8-06)
	"listFollows":  true,
	"getFollow":    true,
	"followEvent":  true,
	"changeFollow": true,
	// manage-categories (E4-07)
	"listCategories":    true,
	"createCategory":    true,
	"updateCategory":    true,
	"deleteCategory":    true,
	"mergeCategory":     true,
	"arrangeCategories": true, // category-order
	// manage-types-and-tags (E4-08)
	"listContentTypes":  true,
	"updateContentType": true,
	"mergeContentType":  true,
	"createContentType": true, // content-type-create (E9-08)
	"deleteContentType": true, // content-type-create (E9-08)
	"listTags":          true,
	"updateTag":         true,
	"mergeTag":          true,
	// news-sources (E8-05)
	"getNewsChoices":      true,
	"followTopic":         true,
	"updateTopic":         true,
	"unfollowTopic":       true,
	"linkFeed":            true,
	"unlinkFeed":          true,
	"lookupFeed":          true,
	"addFeed":             true,
	"updateFeed":          true,
	"retryFeed":           true,
	"getStats":            true, // stats (E4-11)
	"exportArchive":       true, // markdown-export (E4-10)
	"removeWebSupplement": true, // web-supplement (E9-12)
	"removeRequestAnswer": true, // capture-note (E7-06)
}

type contractOperation struct {
	OperationID string `json:"operationId"`
	RequestBody *struct {
		Required bool `json:"required"`
	} `json:"requestBody"`
}

// TestEveryOperationAnswers501 is the scenario "Every declared operation answers 501 until
// implemented" of the api-conventions spec. It reads the bundled contract, so that every
// operation added to api/openapi.yaml is covered as soon as it is generated.
func TestEveryOperationAnswers501(t *testing.T) {
	t.Parallel()
	contractPaths, paths := readContract(t)
	t.Run("Every declared operation answers 501 until implemented", func(t *testing.T) {
		checkEveryOperation(t, contractPaths, paths)
	})
}

// readContract reads the paths of the bundled contract, each with its operations by method, and
// their sorted list.
func readContract(t *testing.T) (contractPaths map[string]map[string]json.RawMessage, paths []string) {
	t.Helper()
	raw, err := os.ReadFile(bundledContract)
	if err != nil {
		t.Fatalf("read bundled contract: %v", err)
	}
	var contract struct {
		Paths map[string]map[string]json.RawMessage `json:"paths"`
	}
	if err := json.Unmarshal(raw, &contract); err != nil {
		t.Fatalf("parse bundled contract: %v", err)
	}
	paths = make([]string, 0, len(contract.Paths))
	for path := range contract.Paths {
		paths = append(paths, path)
	}
	sort.Strings(paths)
	return contract.Paths, paths
}

// contractRoute is the method and the path template of an operation of the contract.
type contractRoute struct{ method, path string }

// contractOperations reads every operation of the bundled contract, by operationId.
func contractOperations(t *testing.T) map[string]contractRoute {
	t.Helper()
	contractPaths, paths := readContract(t)
	operations := map[string]contractRoute{}
	for _, path := range paths {
		for method, rawOperation := range contractPaths[path] {
			if method == "parameters" {
				continue
			}
			var operation contractOperation
			if err := json.Unmarshal(rawOperation, &operation); err != nil {
				t.Fatalf("parse %s %s: %v", method, path, err)
			}
			if _, twice := operations[operation.OperationID]; twice || operation.OperationID == "" {
				t.Fatalf("%s %s: operationId %q missing or given twice", method, path, operation.OperationID)
			}
			operations[operation.OperationID] = contractRoute{strings.ToUpper(method), path}
		}
	}
	return operations
}

func checkEveryOperation(t *testing.T, contractPaths map[string]map[string]json.RawMessage, paths []string) {
	t.Helper()
	f := newFixture(t)
	count := 0
	for _, path := range paths {
		for method, rawOperation := range contractPaths[path] {
			if method == "parameters" {
				continue
			}
			var operation contractOperation
			if err := json.Unmarshal(rawOperation, &operation); err != nil {
				t.Fatalf("parse %s %s: %v", method, path, err)
			}
			if implementedOperations[operation.OperationID] {
				continue
			}
			count++
			t.Run(operation.OperationID, func(t *testing.T) {
				url := path
				for placeholder, value := range pathValues {
					url = strings.ReplaceAll(url, placeholder, value)
				}
				if strings.Contains(url, "{") {
					t.Fatalf("%s: no value for a path parameter of %s; add it to pathValues", operation.OperationID, path)
				}
				body, contentType := "", ""
				if operation.RequestBody != nil && operation.RequestBody.Required {
					var ok bool
					if body, ok = requestBodies[operation.OperationID]; !ok {
						t.Fatalf("%s has a required body and no case in requestBodies", operation.OperationID)
					}
					contentType = "application/json"
				}
				resp := f.do(t, strings.ToUpper(method), url, testToken, contentType, body)
				problem := assertProblem(t, resp, http.StatusNotImplemented)
				if problem.Type != notImplementedType {
					t.Errorf("type = %q, want %s", problem.Type, notImplementedType)
				}
			})
		}
	}
	// The V1 contract declares 26 operations; each implemented one leaves the sweep. Since
	// markdown-export none is left, which the sweep accepts: an operation added to the contract
	// enters it as soon as it is generated (markdown-export design D12).
	if want := 26 - len(implementedOperations); count < want {
		t.Errorf("checked %d operations, want %d at least", count, want)
	}
}
