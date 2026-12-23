.PHONY: check lint test cover

check: lint test

lint:
	gofmt -l . | (! grep .)
	go vet ./...
	golangci-lint run ./...

test:
	go test -race ./...

cover:
	go test -race -coverprofile=coverage.out ./...
	go tool cover -func=coverage.out | tail -1
