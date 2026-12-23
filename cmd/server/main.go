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
	addr := flag.String("addr", ":8080", "address to listen on")
	origin := flag.String("allow-origin", "http://localhost:5173", "browser origin allowed to call the API")
	flag.Parse()

	log := slog.New(slog.NewJSONHandler(os.Stderr, nil))
	if err := run(log, *file, *addr, *origin); err != nil {
		log.Error("server failed", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger, file, addr, origin string) error {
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
		Handler:           api.Middleware(log, origin, app.Handler()),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		IdleTimeout:       60 * time.Second,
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
