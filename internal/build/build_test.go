package build

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/wikidata"
)

func TestSelectEdgesKeepsOnlyChosenNodes(t *testing.T) {
	raw := []RawEdge{
		{"Q1", "Q2", graph.Discoverer, true},
		{"Q2", "Q3", graph.DoctoralAdvisor, true},
		{"Q1", "Q3", graph.InfluencedBy, false},                                         // both ends chosen: kept
		{"Q1", "Q9", graph.SubclassOf, false},                                           // Q9 is not chosen: dropped
		{"Q1", "Q2", graph.Discoverer, true},                                            // duplicate
		{"Q4", "Q4", graph.Discoverer, true},                                            // self edge
		{"Q1", "http://www.wikidata.org/.well-known/genid/abc", graph.Discoverer, true}, // unknown value
	}
	edges, ids := SelectEdges(raw)
	if len(edges) != 3 {
		t.Fatalf("got %d edges, want 3: %v", len(edges), edges)
	}
	if ids["Q9"] || !ids["Q3"] {
		t.Fatalf("ids = %v", ids)
	}
}

func TestDropLeafAdvisees(t *testing.T) {
	edges := []RawEdge{
		{Source: "Q1", Target: "Q2", Relation: graph.DoctoralAdvisor},
		{Source: "Q3", Target: "Q2", Relation: graph.DoctoralAdvisor}, // Q3 is a leaf
		{Source: "Q2", Target: "Q4", Relation: graph.Discoverer},
		{Source: "Q1", Target: "Q4", Relation: graph.InfluencedBy},
	}
	kept := DropLeafAdvisees(edges)
	for _, e := range kept {
		if e.Source == "Q3" {
			t.Fatalf("leaf edge kept: %v", kept)
		}
	}
	if len(kept) != 3 {
		t.Fatalf("got %d edges, want 3", len(kept))
	}
}

func TestAssembleClassifiesAndDrops(t *testing.T) {
	edges := []RawEdge{
		{Source: "Q10", Target: "Q2", Relation: graph.Discoverer},  // relativity -> Einstein
		{Source: "Q3", Target: "Q2", Relation: graph.Discoverer},   // asteroid -> Einstein
		{Source: "Q2", Target: "Q5", Relation: graph.FieldOfWork},  // Einstein -> physics
		{Source: "Q7", Target: "Q2", Relation: graph.InfluencedBy}, // Q7 has no label
	}
	idToInfo := map[string]Info{
		"Q10": {Label: "relativity"},
		"Q2":  {Label: "Einstein", Human: true},
		"Q3":  {Label: "asteroid 2001", Astronomical: true},
		"Q5":  {Label: "physics"},
	}
	g, stats, err := Assemble(edges, idToInfo)
	if err != nil {
		t.Fatal(err)
	}
	want := Stats{Nodes: 4, Edges: 3, People: 1, Fields: 1, Discoveries: 2, DiscoveriesExclAstro: 1, AstronomicalObjects: 1, LargestComponent: 4}
	stats.EdgesByRelation = nil
	if !reflect.DeepEqual(stats, want) {
		t.Fatalf("stats = %+v, want %+v", stats, want)
	}
	if _, ok := g.Index("Q7"); ok {
		t.Fatal("unlabelled node kept")
	}
	if first := g.Node(0).ID; first != "Q2" {
		t.Fatalf("nodes not in Q order, first is %s", first)
	}
}

func TestMergeRowKeepsFirstValues(t *testing.T) {
	var info Info
	mergeRow(&info, wikidata.Row{"label": "Einstein", "human": "true", "year": "1879"})
	mergeRow(&info, wikidata.Row{"label": "other", "human": "false", "year": "1900"})
	if info.Label != "Einstein" || !info.Human || info.Year != 1879 {
		t.Fatalf("info = %+v", info)
	}
}

func TestInfoQueryListsIDs(t *testing.T) {
	q := infoQuery([]string{"Q1", "Q2"})
	if !strings.Contains(q, "wd:Q1 wd:Q2") {
		t.Fatalf("query = %s", q)
	}
}

func TestFetchInfoFallsBackToMulLabel(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		row := `{"x":{"value":"http://www.wikidata.org/entity/Q1"},"label":{"value":"One"}}`
		if strings.Contains(r.FormValue("query"), `"mul"`) {
			row = `{"x":{"value":"http://www.wikidata.org/entity/Q2"},"label":{"value":"Marie Curie"}}`
		}
		_, _ = io.WriteString(w, `{"results":{"bindings":[`+row+`]}}`)
	}))
	defer srv.Close()
	client, err := wikidata.New(wikidata.Config{Endpoint: srv.URL, UserAgent: "test/0.1", Interval: time.Nanosecond})
	if err != nil {
		t.Fatal(err)
	}
	idToInfo, err := FetchInfo(context.Background(), client, []string{"Q1", "Q2"}, 2, 1)
	if err != nil {
		t.Fatal(err)
	}
	if idToInfo["Q1"].Label != "One" || idToInfo["Q2"].Label != "Marie Curie" {
		t.Fatalf("info = %v", idToInfo)
	}
}
