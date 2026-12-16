package analysis_test

import "testing"

// TestStartingTreeProposal follows the requirement « Every user starts with the tree of metier.md
// §6 » of openspec/changes/category-icons/specs/classification/spec.md: in the new tree, « Infra &
// DevOps » is a sub-category, so RG-55 gives its root to a proposal.
func TestStartingTreeProposal(t *testing.T) {
	t.Parallel()
	t.Run("A category proposed for a sub-category of Tech goes under Tech", func(t *testing.T) {
		e := newResultsEnv(t)
		e.userID = e.startingUser(t, "new")
		b, ids := e.submitted(t, 1)
		tech, infra := e.categoryID(t, e.userID, "Tech"), e.categoryID(t, e.userID, "Infra & DevOps")
		e.apply(t, b, valid(t, ids[0], tipInput(0).with("category", kubernetes(infra))))
		created := e.categoryNamed(t, e.userID, "Kubernetes")
		if len(created) != 1 || created[0].ParentID == nil || *created[0].ParentID != tech || created[0].Status != "proposed" {
			t.Fatalf("Kubernetes = %+v, want one, proposed, directly under Tech (%d)", created, tech)
		}
		e.wantFiled(t, ids[0], created[0].ID)
	})
}
