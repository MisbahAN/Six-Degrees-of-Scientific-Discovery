.PHONY: check lint test web hooks cover

check: lint test web

lint:
	gofmt -l . | (! grep .)
	go vet ./...
	golangci-lint run ./...

test:
	go test -race ./...

web:
	cd web && npm ci --silent && npx biome ci . && npx tsc --noEmit && npm test

# One-time setup per clone: run make check before every push.
hooks:
	git config core.hooksPath .githooks

cover:
	go test -race -coverprofile=coverage.out ./...
	go tool cover -func=coverage.out | tail -1
