// Package search finds nodes by the start of their name, fast enough to run on every keystroke.
package search

import (
	"sort"
	"strings"
	"unicode"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

// Index holds one entry per word start of every label, sorted, so a prefix
// is a binary search. "theory of relativity" is found by "the", "of" and "rel".
type Index struct {
	g       *graph.Graph
	entries []entry
}

type entry struct {
	key  string // normalized text from a word start to the end of the label
	node uint32
	rank uint8 // 0 when the key starts the label, 1 when it starts a later word
}

// plainLetters folds the common Latin accents. shortcut: other scripts and rarer
// accents are only lowercased; swap in golang.org/x/text if that is missed.
var plainLetters = strings.NewReplacer(
	"à", "a", "á", "a", "â", "a", "ã", "a", "ä", "a", "å", "a", "ā", "a", "ă", "a", "ą", "a",
	"ç", "c", "ć", "c", "č", "c", "ď", "d", "đ", "d",
	"è", "e", "é", "e", "ê", "e", "ë", "e", "ē", "e", "ę", "e", "ě", "e",
	"ì", "i", "í", "i", "î", "i", "ï", "i", "ī", "i", "ı", "i",
	"ł", "l", "ñ", "n", "ń", "n", "ň", "n",
	"ò", "o", "ó", "o", "ô", "o", "õ", "o", "ö", "o", "ø", "o", "ō", "o", "ő", "o",
	"ř", "r", "ś", "s", "š", "s", "ş", "s", "ť", "t",
	"ù", "u", "ú", "u", "û", "u", "ü", "u", "ū", "u", "ů", "u", "ű", "u",
	"ý", "y", "ÿ", "y", "ź", "z", "ż", "z", "ž", "z", "ß", "ss", "æ", "ae", "œ", "oe",
)

// Normalize lowercases text and removes common accents, so "Pasteur" and "pásteur" match.
func Normalize(s string) string { return plainLetters.Replace(strings.ToLower(s)) }

// New indexes every node of g.
func New(g *graph.Graph) *Index {
	idx := &Index{g: g}
	for i := range g.NodeCount() {
		label := Normalize(g.Node(uint32(i)).Label)
		idx.entries = append(idx.entries, entry{label, uint32(i), 0})
		for pos, r := range label {
			if pos > 0 && label[pos-1] == ' ' && (unicode.IsLetter(r) || unicode.IsDigit(r)) {
				idx.entries = append(idx.entries, entry{label[pos:], uint32(i), 1})
			}
		}
	}
	sort.Slice(idx.entries, func(a, b int) bool { return idx.entries[a].key < idx.entries[b].key })
	return idx
}

// Find returns up to limit nodes whose label, or a word in it, starts with query.
// An exact label comes first, then the better connected node, so "Newton"
// finds the scientist before an obscure namesake.
func (idx *Index) Find(query string, limit int) []uint32 {
	q := Normalize(strings.TrimSpace(query))
	if q == "" || limit <= 0 {
		return nil
	}
	start := sort.Search(len(idx.entries), func(i int) bool { return idx.entries[i].key >= q })
	best := map[uint32]entry{}
	for _, e := range idx.entries[start:] {
		if !strings.HasPrefix(e.key, q) {
			break
		}
		if old, seen := best[e.node]; !seen || e.rank < old.rank {
			best[e.node] = e
		}
	}
	hits := make([]entry, 0, len(best))
	for _, e := range best {
		hits = append(hits, e)
	}
	sort.Slice(hits, func(a, b int) bool {
		x, y := hits[a], hits[b]
		exactX, exactY := x.rank == 0 && x.key == q, y.rank == 0 && y.key == q
		if exactX != exactY {
			return exactX
		}
		if dx, dy := idx.g.Degree(x.node), idx.g.Degree(y.node); dx != dy {
			return dx > dy
		}
		if x.rank != y.rank {
			return x.rank < y.rank
		}
		return x.node < y.node
	})
	nodes := make([]uint32, 0, min(limit, len(hits)))
	for _, e := range hits[:min(limit, len(hits))] {
		nodes = append(nodes, e.node)
	}
	return nodes
}
