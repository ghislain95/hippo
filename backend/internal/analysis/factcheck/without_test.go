package factcheck_test

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

func TestWithoutAddresses(t *testing.T) {
	t.Parallel()
	for text, want := range map[string]string{
		"":                               "",
		"Une phrase, sans adresse.":      "Une phrase, sans adresse.",
		"Node.js 24 et orane.dev, et/ou": "Node.js 24 et orane.dev, et/ou",
		"Voir https://orane.example.com/prix?a=1, puis cliquer.": "Voir …, puis cliquer.",
		"Voir (www.orane.example.com).":                          "Voir (…).",
		"Voir WWW.orane.example.com!":                            "Voir …!",
		"Lire docs.orane.example.com/guide.":                     "Lire ….",
		"Écrire à contact@orane.example.com.":                    "Écrire à ….",
		"curl -fsSL https://orane.example.com/install.sh | sh":   "curl -fsSL … | sh",
		"Ouvrir http://localhost:8420 dans un navigateur":        "Ouvrir … dans un navigateur",
		"https://a.example.com https://b.example.com":            "… …",
		"docs.example.com/https://b.example.com":                 "…",
		"ftp://hugo:secret@orane.example.com/a@b.example.com":    "…",
	} {
		if got := factcheck.WithoutAddresses(text); got != want {
			t.Errorf("WithoutAddresses(%q) = %q, want %q", text, got, want)
		}
	}
}

// What is left never holds an address, whatever stood beside the one removed.
func FuzzWithoutAddresses(f *testing.F) {
	for _, seed := range []string{
		"www.www.example.com", "a.example.com/www.b.example.com", "x@www.example.com/y@z.example.com", "https://.", "www..", "a://://b",
		"é.example.com/a", "a@b.example.com.c.example.com/d", "www.a@b.example.com",
	} {
		f.Add(seed)
	}
	f.Fuzz(func(t *testing.T, text string) {
		if got := factcheck.WithoutAddresses(text); factcheck.HoldsAddress(got) {
			t.Errorf("WithoutAddresses(%q) = %q, which holds an address", text, got)
		}
	})
}
