// Command loadtest runs many simulated users against a local server. Each user
// asks for a random pair, streams the search over a WebSocket, waits a moment,
// and repeats. These are simulated users on one machine, not real visitors.
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"math/rand/v2"
	"net/http"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
)

type pair struct {
	From struct{ ID string } `json:"from"`
	To   struct{ ID string } `json:"to"`
}

type sample struct {
	d  time.Duration
	ok bool
}

func main() {
	base := flag.String("url", "http://localhost:8080", "server address")
	users := flag.Int("users", 1000, "simulated users running at once")
	duration := flag.Duration("duration", 30*time.Second, "how long to run")
	out := flag.String("out", "bench/loadtest.json", "where to write the results")
	machine := flag.String("machine", "", "hardware description to record")
	flag.Parse()

	ctx, stop := context.WithTimeout(context.Background(), *duration)
	var (
		mu      sync.Mutex
		samples []sample
		wg      sync.WaitGroup
	)
	begin := time.Now()
	for i := range *users {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rng := rand.New(rand.NewPCG(uint64(i), 7))
			time.Sleep(time.Duration(rng.IntN(5000)) * time.Millisecond) // ramp up over 5 s
			for ctx.Err() == nil {
				d, ok := oneSearch(ctx, *base)
				if ctx.Err() != nil {
					return
				}
				mu.Lock()
				samples = append(samples, sample{d, ok})
				mu.Unlock()
				time.Sleep(time.Duration(1000+rng.IntN(2000)) * time.Millisecond) // think time
			}
		}()
	}
	wg.Wait()
	stop()

	var good []time.Duration
	for _, s := range samples {
		if s.ok {
			good = append(good, s.d)
		}
	}
	slices.Sort(good)
	at := func(q float64) float64 {
		if len(good) == 0 {
			return 0
		}
		return float64(good[min(len(good)-1, int(q*float64(len(good))))].Microseconds()) / 1000
	}
	res := map[string]any{
		"simulatedUsers": *users, "seconds": time.Since(begin).Seconds(), "searches": len(samples),
		"failed": len(samples) - len(good), "p50Millis": at(0.5), "p95Millis": at(0.95), "p99Millis": at(0.99),
		"note": "simulated users on one machine, not real visitors", "machine": *machine,
	}
	data, _ := json.MarshalIndent(res, "", "  ")
	if err := os.WriteFile(*out, append(data, '\n'), 0o644); err != nil {
		log.Fatal(err)
	}
	fmt.Println(string(data))
}

// oneSearch is a whole visit: pick a pair, open the socket, stream until the answer.
func oneSearch(ctx context.Context, base string) (time.Duration, bool) {
	start := time.Now()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, base+"/api/surprise", nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return 0, false
	}
	var p pair
	err = json.NewDecoder(resp.Body).Decode(&p)
	_ = resp.Body.Close()
	if err != nil || resp.StatusCode != http.StatusOK {
		return 0, false
	}
	conn, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(base, "http")+"/api/ws", nil)
	if err != nil {
		return 0, false
	}
	defer conn.CloseNow()      //nolint:errcheck
	conn.SetReadLimit(1 << 20) // a round of 700 nodes is bigger than the 32 KB default
	msg, _ := json.Marshal(map[string]string{"type": "search", "from": p.From.ID, "to": p.To.ID})
	if conn.Write(ctx, websocket.MessageText, msg) != nil {
		return 0, false
	}
	for {
		_, data, err := conn.Read(ctx)
		if err != nil {
			return 0, false
		}
		var m struct{ Type string }
		if json.Unmarshal(data, &m) != nil {
			return 0, false
		}
		switch m.Type {
		case "path", "no_path":
			_ = conn.Close(websocket.StatusNormalClosure, "")
			return time.Since(start), true
		case "error":
			return 0, false
		}
	}
}
