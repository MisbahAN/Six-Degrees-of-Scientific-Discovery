package api

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/snapshot"
)

// chainServer serves Q1 - Q2 - ... - Q8 and a lonely Q9.
func chainServer(t *testing.T) (*httptest.Server, *Server) {
	t.Helper()
	b := graph.NewBuilder()
	for i := 1; i <= 9; i++ {
		b.AddNode(graph.Node{ID: fmt.Sprintf("Q%d", i), Label: fmt.Sprintf("node %d", i), Type: graph.Discovery})
	}
	for i := 1; i < 8; i++ {
		if err := b.AddEdge(fmt.Sprintf("Q%d", i), fmt.Sprintf("Q%d", i+1), graph.InfluencedBy); err != nil {
			t.Fatal(err)
		}
	}
	app := New(b.Build(), snapshot.Meta{}, slog.New(slog.NewTextHandler(io.Discard, nil)), "http://localhost:5173")
	srv := httptest.NewServer(app.Handler())
	t.Cleanup(srv.Close)
	return srv, app
}

func dial(t *testing.T, srv *httptest.Server) *websocket.Conn {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	conn, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(srv.URL, "http")+"/api/ws", &websocket.DialOptions{
		HTTPHeader: http.Header{"Origin": {"http://localhost:5173"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.CloseNow() })
	return conn
}

func readMsg(t *testing.T, conn *websocket.Conn) map[string]any {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, data, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	var msg map[string]any
	if err := json.Unmarshal(data, &msg); err != nil {
		t.Fatal(err)
	}
	return msg
}

func sendSearch(t *testing.T, conn *websocket.Conn, to string) {
	t.Helper()
	data, _ := json.Marshal(searchRequest{Type: "search", From: "Q1", To: to})
	if err := conn.Write(context.Background(), websocket.MessageText, data); err != nil {
		t.Fatal(err)
	}
}

func TestWSStreamsOneMessagePerLevel(t *testing.T) {
	srv, _ := chainServer(t)
	conn := dial(t, srv)
	sendSearch(t, conn, "Q8")

	if msg := readMsg(t, conn); msg["type"] != "start" {
		t.Fatalf("first message = %v", msg)
	}
	levels := 0
	for {
		msg := readMsg(t, conn)
		if msg["type"] == "level" {
			levels++
			continue
		}
		if msg["type"] != "path" || len(msg["nodes"].([]any)) != 8 {
			t.Fatalf("final message = %v", msg)
		}
		break
	}
	if levels != 7 { // seven hops, one message each
		t.Fatalf("levels = %d, want 7", levels)
	}
}

func TestWSNoPathAndBadInput(t *testing.T) {
	srv, _ := chainServer(t)
	conn := dial(t, srv)

	sendSearch(t, conn, "Q9")
	readMsg(t, conn) // start
	if msg := readMsg(t, conn); msg["type"] != "level" {
		t.Fatalf("want a level, got %v", msg)
	}
	for {
		msg := readMsg(t, conn)
		if msg["type"] == "no_path" {
			break
		}
		if msg["type"] != "level" {
			t.Fatalf("unexpected %v", msg)
		}
	}

	for name, send := range map[string]func(){
		"bad id":     func() { sendSearch(t, conn, "nope") },
		"unknown id": func() { sendSearch(t, conn, "Q404") },
		"bad json":   func() { _ = conn.Write(context.Background(), websocket.MessageText, []byte("{")) },
	} {
		send()
		if msg := readMsg(t, conn); msg["type"] != "error" {
			t.Errorf("%s: got %v, want an error message", name, msg)
		}
	}
}

func TestWSRejectsOtherOrigins(t *testing.T) {
	srv, _ := chainServer(t)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(srv.URL, "http")+"/api/ws", &websocket.DialOptions{
		HTTPHeader: http.Header{"Origin": {"https://evil.example"}},
	})
	if err == nil {
		t.Fatal("want the upgrade to be refused")
	}
}

func TestWSClosesOnShutdown(t *testing.T) {
	srv, app := chainServer(t)
	conn := dial(t, srv)
	app.Shutdown()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, _, err := conn.Read(ctx)
	if got := websocket.CloseStatus(err); got != websocket.StatusGoingAway {
		t.Fatalf("close status = %v (%v), want going away", got, err)
	}
}

func TestLevelSampleOnlyHasKnownParents(t *testing.T) {
	_, app := chainServer(t)
	from, _ := app.g.Index("Q1")
	to, _ := app.g.Index("Q2")
	sent := map[uint32]bool{from: true}
	level := graph.Level{FromStart: true, Depth: 1, Reached: []uint32{to, 5}, Parents: []uint32{from, 7}}
	msg := app.levelMessage(level, sent, nil)
	if msg.Reached != 2 || len(msg.Nodes) != 1 || msg.Nodes[0].ID != "Q2" || msg.Nodes[0].Parent != "Q1" {
		t.Fatalf("msg = %+v", msg)
	}
}

func TestLevelSampleKeepsPathNodesWhenCapped(t *testing.T) {
	_, app := chainServer(t)
	from, _ := app.g.Index("Q1")
	to, _ := app.g.Index("Q2")
	reached := make([]uint32, 0, maxNodesPerLevel+1)
	parents := make([]uint32, 0, maxNodesPerLevel+1)
	for i := 0; i <= maxNodesPerLevel; i++ {
		reached = append(reached, to)
		parents = append(parents, from)
	}
	level := graph.Level{FromStart: true, Depth: 1, Reached: reached, Parents: parents}
	msg := app.levelMessage(level, map[uint32]bool{from: true}, map[uint32]bool{to: true})
	if len(msg.Nodes) != maxNodesPerLevel || msg.Nodes[0].ID != "Q2" {
		t.Fatalf("got %d nodes, first %v", len(msg.Nodes), msg.Nodes[0])
	}
}

func TestSearchWaitsForASlot(t *testing.T) {
	_, app := chainServer(t)
	app.slotWait = 2 * time.Second
	for range maxSearches {
		app.slots <- struct{}{}
	}
	go func() { time.Sleep(100 * time.Millisecond); app.release() }()
	if !app.acquire(context.Background()) {
		t.Fatal("should have got the slot that was freed")
	}
	app.slotWait = 50 * time.Millisecond
	if app.acquire(context.Background()) {
		t.Fatal("all slots are taken, want busy after the wait")
	}
}
