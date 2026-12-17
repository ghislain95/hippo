package mistral

import (
	"net/http"
	"testing"
)

// The sound and the key go to the service alone, whatever HTTPS_PROXY says. The setting is read and
// not played: net/http reads the variables once per process, and never for a server of a test.
func TestNoProxy(t *testing.T) {
	c, err := New("test-key")
	if err != nil {
		t.Fatal(err)
	}
	if transport, ok := c.http.Transport.(*http.Transport); !ok || transport.Proxy != nil {
		t.Errorf("transport %T with a proxy, want none", c.http.Transport)
	}
}
