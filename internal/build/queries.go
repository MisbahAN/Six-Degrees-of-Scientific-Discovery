// Package build turns Wikidata answers into a graph snapshot.
package build

import "github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"

// EdgeQuery fetches the pairs (?s, ?o) joined by one relation.
type EdgeQuery struct {
	Name     string
	Relation graph.Relation
	Core     bool // core edges choose the nodes; the others only join nodes already chosen
	SPARQL   string
}

// Queries is everything the build asks Wikidata for. Each query ends in a stable
// ORDER BY so paging is safe, and stays narrow enough to finish inside
// Wikidata's 60 second limit. Properties were checked on 2026-12-23.
var Queries = []EdgeQuery{
	{"discoverers", graph.Discoverer, true,
		`SELECT ?s ?o WHERE { ?s wdt:P61 ?o } ORDER BY ?s ?o`},
	{"doctoral advisors", graph.DoctoralAdvisor, true,
		`SELECT ?s ?o WHERE { ?s wdt:P184 ?o } ORDER BY ?s ?o`},
	{"fields of advised people", graph.FieldOfWork, true,
		`SELECT ?s ?o WHERE { ?s wdt:P101 ?o . ?s wdt:P184 [] } ORDER BY ?s ?o`},
	{"fields of discoverers", graph.FieldOfWork, true,
		`SELECT ?s ?o WHERE { ?s wdt:P101 ?o . [] wdt:P61 ?s } ORDER BY ?s ?o`},
	{"sciences and what they study", graph.StudiedBy, true,
		`SELECT ?s ?o WHERE { ?s wdt:P2579 ?o } ORDER BY ?s ?o`},
	{"teachers", graph.StudentOf, false,
		`SELECT ?s ?o WHERE { ?s wdt:P1066 ?o } ORDER BY ?s ?o`},
	{"influences", graph.InfluencedBy, false,
		`SELECT ?s ?o WHERE { ?s wdt:P737 ?o } ORDER BY ?s ?o`},
	{"discoveries named after people", graph.NamedAfter, false,
		`SELECT ?s ?o WHERE { ?s wdt:P138 ?o . ?s wdt:P61 [] } ORDER BY ?s ?o`},
	{"kinds of discoveries", graph.SubclassOf, false,
		`SELECT ?s ?o WHERE { ?s wdt:P279 ?o . ?s wdt:P61 [] } ORDER BY ?s ?o`},
	{"kinds of sciences", graph.SubclassOf, false,
		`SELECT ?s ?o WHERE { ?s wdt:P279 ?o . [] wdt:P2579 ?s } ORDER BY ?s ?o`},
	{"parts of discoveries", graph.PartOf, false,
		`SELECT ?s ?o WHERE { ?s wdt:P361 ?o . ?s wdt:P61 [] } ORDER BY ?s ?o`},
}
