package api

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/snapshot"
)

func testServer(t *testing.T) *httptest.Server {
	t.Helper()
	b := graph.NewBuilder()
	b.AddNode(graph.Node{ID: "Q1", Label: "Albert Einstein", Type: graph.Person, Year: 1879})
	b.AddNode(graph.Node{ID: "Q2", Label: "theory of relativity", Type: graph.Discovery})
	b.AddNode(graph.Node{ID: "Q3", Label: "Pasteur", Type: graph.Person})
	b.AddNode(graph.Node{ID: "Q4", Label: "Louis Pasteur", Type: graph.Person})
	b.AddNode(graph.Node{ID: "Q5", Label: "island", Type: graph.Discovery})
	for _, e := range []struct {
		s, t string
		r    graph.Relation
	}{{"Q2", "Q1", graph.Discoverer}, {"Q3", "Q4", graph.InfluencedBy}} {
		if err := b.AddEdge(e.s, e.t, e.r); err != nil {
			t.Fatal(err)
		}
	}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	srv := httptest.NewServer(New(b.Build(), snapshot.Meta{Version: "test"}, log, "http://localhost:5173").Handler())
	t.Cleanup(srv.Close)
	return srv
}

func get(t *testing.T, url string) (int, map[string]any) {
	t.Helper()
	resp, err := http.Get(url) //nolint:gosec // test server on localhost
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	var body map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	return resp.StatusCode, body
}

func TestSearchFindsByPrefixAndWord(t *testing.T) {
	srv := testServer(t)
	for q, want := range map[string]string{"albert": "Q1", "relat": "Q2", "EINSTEIN": "Q1", "pásteur": "Q3"} {
		status, body := get(t, srv.URL+"/api/search?q="+q)
		results, _ := body["results"].([]any)
		if status != 200 || len(results) == 0 || results[0].(map[string]any)["id"] != want {
			t.Errorf("q=%s: status %d, body %v, want first %s", q, status, body, want)
		}
	}
	_, body := get(t, srv.URL+"/api/search?q=zzz")
	if results, ok := body["results"].([]any); !ok || len(results) != 0 {
		t.Errorf("no match should give an empty list, got %v", body)
	}
}

func TestSearchRejectsBadInput(t *testing.T) {
	srv := testServer(t)
	for _, path := range []string{"/api/search?q=a&limit=0", "/api/search?q=a&limit=999", "/api/search?q=a&limit=x"} {
		if status, _ := get(t, srv.URL+path); status != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400", path, status)
		}
	}
}

func TestPath(t *testing.T) {
	srv := testServer(t)
	status, body := get(t, srv.URL+"/api/path?from=Q2&to=Q1")
	hops, _ := body["hops"].([]any)
	if status != 200 || body["found"] != true || len(hops) != 1 {
		t.Fatalf("status %d, body %v", status, body)
	}
	if hop := hops[0].(map[string]any); hop["property"] != "P61" || hop["out"] != true {
		t.Errorf("hop = %v", hop)
	}
	// Walking the other way reads the same edge from its other end.
	_, body = get(t, srv.URL+"/api/path?from=Q1&to=Q2")
	if hop := body["hops"].([]any)[0].(map[string]any); hop["out"] != false {
		t.Errorf("reverse hop = %v", hop)
	}
}

func TestPathStates(t *testing.T) {
	srv := testServer(t)
	cases := []struct {
		name, path string
		status     int
		found      any
	}{
		{"same node", "/api/path?from=Q1&to=Q1", 200, true},
		{"no path", "/api/path?from=Q1&to=Q5", 200, false},
		{"unknown id", "/api/path?from=Q1&to=Q999", 404, nil},
		{"bad id", "/api/path?from=Q1&to=bad", 400, nil},
		{"missing id", "/api/path?from=Q1", 400, nil},
	}
	for _, tc := range cases {
		status, body := get(t, srv.URL+tc.path)
		if status != tc.status || body["found"] != tc.found {
			t.Errorf("%s: status %d, body %v", tc.name, status, body)
		}
	}
}

func TestNodeAndSurpriseAndMeta(t *testing.T) {
	srv := testServer(t)
	status, body := get(t, srv.URL+"/api/node/Q1")
	if status != 200 || body["degree"] != float64(1) {
		t.Fatalf("node: status %d, body %v", status, body)
	}
	if status, _ := get(t, srv.URL+"/api/node/Q404"); status != 404 {
		t.Errorf("unknown node status %d", status)
	}
	if status, body := get(t, srv.URL+"/api/meta"); status != 200 || body["version"] != "test" {
		t.Errorf("meta: %d %v", status, body)
	}
	if status, body := get(t, srv.URL+"/api/surprise"); status != 503 && status != 200 {
		t.Errorf("surprise: %d %v", status, body)
	}
	for _, p := range []string{"/healthz", "/readyz"} {
		if status, _ := get(t, srv.URL+p); status != 200 {
			t.Errorf("%s: status %d", p, status)
		}
	}
}

func TestConstellation(t *testing.T) {
	srv := testServer(t)
	status, body := get(t, srv.URL+"/api/constellation")
	nodes, _ := body["nodes"].([]any)
	if status != 200 || len(nodes) == 0 {
		t.Fatalf("status %d, body %v", status, body)
	}
	if first := nodes[0].(map[string]any); first["id"] == nil || first["x"] == nil {
		t.Fatalf("node = %v", first)
	}
}
