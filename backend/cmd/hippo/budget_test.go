package main

import (
	"encoding/json"
	"net/http"
	"testing"
)

// TestDefaultBudget follows the requirement « The budget is 7 dollars unless configured » of
// openspec/changes/web-supplement/specs/web-supplement (RG-81), on the service itself.
func TestDefaultBudget(t *testing.T) {
	budgetOf := func(t *testing.T, env map[string]string) float64 {
		t.Helper()
		startService(t, env)
		status, body := api(t, env, http.MethodGet, "/api/stats", "", nil)
		var stats struct {
			MonthlyBudgetUSD *float64 `json:"monthly_budget_usd"`
		}
		if err := json.Unmarshal(body, &stats); err != nil || status != http.StatusOK || stats.MonthlyBudgetUSD == nil {
			t.Fatalf("GET /api/stats: status %d, %v, body %s", status, err, body)
		}
		return *stats.MonthlyBudgetUSD
	}

	t.Run("Without a configured budget the budget is 7", func(t *testing.T) {
		if got := budgetOf(t, serviceEnv(t)); got != 7 {
			t.Errorf("monthly_budget_usd = %v, want 7", got)
		}
	})

	t.Run("A configured budget wins", func(t *testing.T) {
		env := serviceEnv(t)
		env["MONTHLY_BUDGET_USD"] = "5"
		if got := budgetOf(t, env); got != 5 {
			t.Errorf("monthly_budget_usd = %v, want 5", got)
		}
	})
}
