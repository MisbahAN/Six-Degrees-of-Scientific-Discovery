# Build:  docker build -t six-degrees .   (needs data/graph/graph.jsonl.gz from `go run ./cmd/build`)
# Run:    docker run --rm -p 8080:8080 -e ALLOW_ORIGIN=http://localhost:5173 six-degrees
FROM golang:1.25 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server ./cmd/server

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
COPY data/graph/graph.jsonl.gz /data/graph.jsonl.gz
ENV BEHIND_PROXY=1
EXPOSE 8080
ENTRYPOINT ["/server", "-snapshot", "/data/graph.jsonl.gz"]
