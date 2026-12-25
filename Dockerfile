# Build:  docker build -t six-degrees .   (downloads the graph snapshot from the GitHub release below)
# Run:    docker run --rm -p 8080:8080 -e ALLOW_ORIGIN=http://localhost:5173 six-degrees
FROM golang:1.25 AS build
ARG SNAPSHOT_URL=https://github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/releases/download/snapshot-9a0d09d30ced/graph.jsonl.gz
RUN curl -fsSL "$SNAPSHOT_URL" -o /graph.jsonl.gz
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server ./cmd/server

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
COPY --from=build /graph.jsonl.gz /data/graph.jsonl.gz
ENV BEHIND_PROXY=1
ENV GOMEMLIMIT=380MiB
EXPOSE 8080
ENTRYPOINT ["/server", "-snapshot", "/data/graph.jsonl.gz"]
