package analysis_test

import "testing"

// TestStartingTreeProposal follows the requirement « Every user starts with the tree of metier.md
// §6 » of openspec/specs/classification/spec.md: in the starting tree, « Infra & DevOps » is on the
// second level, so a proposal under it is on the third, the last one RG-55 allows.
func TestStartingTreeProposal(t *testing.T) {
	t.Parallel()
	t.Run("A category proposed for a sub-category of Tech goes under Tech", func(t *testing.T) {
		e := newResultsEnv(t)
		e.userID = e.startingUser(t, "new")
		b, ids := e.submitted(t, 1)
		infra := e.categoryID(t, e.userID, "Infra & DevOps")
		e.apply(t, b, valid(t, ids[0], tipInput(0).with("category", kubernetes(infra))))
		created := e.categoryNamed(t, e.userID, "Kubernetes")
		if len(created) != 1 || created[0].ParentID == nil || *created[0].ParentID != infra || created[0].Status != "proposed" {
			t.Fatalf("Kubernetes = %+v, want one, proposed, directly under Infra & DevOps (%d)", created, infra)
		}
		e.wantFiled(t, ids[0], created[0].ID)
	})
}
