// Command server serves the graph over REST and WebSocket.
package main

import (
	"context"
	"errors"
	"flag"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/api"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/snapshot"
)

func main() {
	file := flag.String("snapshot", "data/graph/graph.jsonl.gz", "graph snapshot written by cmd/build")
	addr := flag.String("addr", ":"+envOr("PORT", "8080"), "address to listen on (Cloud Run sets PORT)")
	origin := flag.String("allow-origin", envOr("ALLOW_ORIGIN", "http://localhost:5173"), "browser origin allowed to call the API")
	rate := flag.Float64("rate", 20, "requests a second allowed per client")
	burst := flag.Int("burst", 40, "requests a client may send at once")
	behindProxy := flag.Bool("behind-proxy", os.Getenv("BEHIND_PROXY") == "1", "take the client address from X-Forwarded-For")
	flag.Parse()

	log := slog.New(slog.NewJSONHandler(os.Stderr, nil))
	if err := run(log, *file, *addr, *origin, api.NewLimiter(*rate, *burst, *behindProxy)); err != nil {
		log.Error("server failed", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger, file, addr, origin string, limiter *api.Limiter) error {
	began := time.Now()
	f, err := os.Open(file)
	if err != nil {
		return err
	}
	g, meta, err := snapshot.Read(f)
	_ = f.Close()
	if err != nil {
		return err
	}
	log.Info("graph loaded", "version", meta.Version, "nodes", g.NodeCount(), "edges", g.EdgeCount(), "took", time.Since(began).String())

	app := api.New(g, meta, log, origin)
	srv := &http.Server{
		Addr:              addr,
		Handler:           api.Middleware(log, origin, limiter.Limit(app.Handler())),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	errc := make(chan error, 1)
	go func() { errc <- srv.ListenAndServe() }()
	log.Info("listening", "addr", addr)

	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}
	log.Info("shutting down")
	app.Shutdown()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

func envOr(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}
