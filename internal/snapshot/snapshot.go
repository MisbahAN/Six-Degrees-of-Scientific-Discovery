// Package snapshot saves a graph to one gzipped JSON-lines file and loads it back.
//
// Line kinds: "n" node, "e" edge (by node index), and a last "m" line with the
// metadata. The version is a hash of the nodes and edges alone, so two builds
// of the same Wikidata answers have the same version even if the build time differs.
package snapshot

import (
	"bufio"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

// Meta describes a snapshot. Stats is kept as raw JSON so this package does not
// depend on how the build counts things.
type Meta struct {
	Version string          `json:"version"`
	BuiltAt string          `json:"builtAt"`
	Source  string          `json:"source"`
	Stats   json.RawMessage `json:"stats"`
}

type line struct {
	Kind        string         `json:"k"`
	ID          string         `json:"id,omitempty"`
	Label       string         `json:"l,omitempty"`
	Description string         `json:"d,omitempty"`
	Type        graph.NodeType `json:"t,omitempty"`
	Year        int16          `json:"y,omitempty"`
	Source      *uint32        `json:"s,omitempty"`
	Target      *uint32        `json:"o,omitempty"`
	Relation    graph.Relation `json:"r,omitempty"`
	Meta        *Meta          `json:"m,omitempty"`
}

// Write saves g and returns its version. meta.Version is set from the content.
func Write(w io.Writer, g *graph.Graph, meta Meta) (string, error) {
	zw := gzip.NewWriter(w)
	hash := sha256.New()
	enc := json.NewEncoder(io.MultiWriter(zw, hash))
	for i := range g.NodeCount() {
		n := g.Node(uint32(i))
		if err := enc.Encode(line{Kind: "n", ID: n.ID, Label: n.Label, Description: n.Description, Type: n.Type, Year: n.Year}); err != nil {
			return "", err
		}
	}
	var encodeErr error
	g.ForEachEdge(func(source, target uint32, rel graph.Relation) {
		if encodeErr == nil {
			encodeErr = enc.Encode(line{Kind: "e", Source: &source, Target: &target, Relation: rel})
		}
	})
	if encodeErr != nil {
		return "", encodeErr
	}
	meta.Version = hex.EncodeToString(hash.Sum(nil))[:12]
	if err := json.NewEncoder(zw).Encode(line{Kind: "m", Meta: &meta}); err != nil {
		return "", err
	}
	return meta.Version, zw.Close()
}

// Read loads a snapshot and rebuilds the graph.
func Read(r io.Reader) (*graph.Graph, Meta, error) {
	zr, err := gzip.NewReader(r)
	if err != nil {
		return nil, Meta{}, fmt.Errorf("snapshot: %w", err)
	}
	defer func() { _ = zr.Close() }()
	b := graph.NewBuilder()
	var ids []string
	var meta *Meta
	sc := bufio.NewScanner(zr)
	sc.Buffer(make([]byte, 1<<20), 1<<20)
	for sc.Scan() {
		var l line
		if err := json.Unmarshal(sc.Bytes(), &l); err != nil {
			return nil, Meta{}, fmt.Errorf("snapshot: bad line: %w", err)
		}
		switch l.Kind {
		case "n":
			b.AddNode(graph.Node{ID: l.ID, Label: l.Label, Description: l.Description, Type: l.Type, Year: l.Year})
			ids = append(ids, l.ID)
		case "e":
			if l.Source == nil || l.Target == nil || int(*l.Source) >= len(ids) || int(*l.Target) >= len(ids) {
				return nil, Meta{}, errors.New("snapshot: edge points at a missing node")
			}
			if err := b.AddEdge(ids[*l.Source], ids[*l.Target], l.Relation); err != nil {
				return nil, Meta{}, fmt.Errorf("snapshot: %w", err)
			}
		case "m":
			meta = l.Meta
		default:
			return nil, Meta{}, fmt.Errorf("snapshot: unknown line kind %q", l.Kind)
		}
	}
	if err := sc.Err(); err != nil {
		return nil, Meta{}, fmt.Errorf("snapshot: %w", err)
	}
	if meta == nil {
		return nil, Meta{}, errors.New("snapshot: no metadata line, the file is cut short")
	}
	return b.Build(), *meta, nil
}
