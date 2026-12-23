package build

import (
	"regexp"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

// itemID matches Wikidata items. "Unknown value" statements come back as blank-node
// URIs instead, and would break a later query if they were kept.
var itemID = regexp.MustCompile(`^Q[1-9][0-9]*$`)

// RawEdge is one fetched pair, still by Wikidata id.
type RawEdge struct {
	Source, Target string
	Relation       graph.Relation
	Core           bool
}

// SelectEdges keeps every core edge, then the other edges whose two ends are both
// chosen by core edges. Open-ended relations like "subclass of" would otherwise
// pull in generic hubs ("concept") that make every path short and dull.
// Duplicates and self edges are dropped.
func SelectEdges(raw []RawEdge) (edges []RawEdge, ids map[string]bool) {
	ids = map[string]bool{}
	valid := raw[:0:0]
	for _, e := range raw {
		if itemID.MatchString(e.Source) && itemID.MatchString(e.Target) {
			valid = append(valid, e)
		}
	}
	raw = valid
	for _, e := range raw {
		if e.Core {
			ids[e.Source], ids[e.Target] = true, true
		}
	}
	seen := map[RawEdge]bool{}
	for _, e := range raw {
		if e.Source == e.Target || !ids[e.Source] || !ids[e.Target] {
			continue
		}
		e.Core = false // identity of an edge is its ends and relation, not why it was fetched
		if !seen[e] {
			seen[e] = true
			edges = append(edges, e)
		}
	}
	return edges, ids
}

// DropLeafAdvisees removes people whose only link is one teacher or advisor.
// Such leaves cannot lie on a path between two other nodes and would add
// hundreds of thousands of label lookups for nothing.
// shortcut: they can no longer be searched for; revisit if that is missed.
func DropLeafAdvisees(edges []RawEdge) []RawEdge {
	degree := map[string]int{}
	for _, e := range edges {
		degree[e.Source]++
		degree[e.Target]++
	}
	kept := edges[:0:0]
	for _, e := range edges {
		teaching := e.Relation == graph.DoctoralAdvisor || e.Relation == graph.StudentOf
		if teaching && (degree[e.Source] == 1 || degree[e.Target] == 1) {
			continue
		}
		kept = append(kept, e)
	}
	return kept
}
