package api

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func request(ip string) *http.Request {
	r := httptest.NewRequest(http.MethodGet, "/api/search", nil)
	r.RemoteAddr = ip + ":1234"
	return r
}

func TestLimiterBurstThenRefill(t *testing.T) {
	now := time.Unix(0, 0)
	l := NewLimiter(2, 3, false)
	l.now = func() time.Time { return now }
	for i := range 3 {
		if !l.Allow(request("1.1.1.1")) {
			t.Fatalf("request %d refused inside the burst", i)
		}
	}
	if l.Allow(request("1.1.1.1")) {
		t.Fatal("fourth request should be refused")
	}
	if !l.Allow(request("2.2.2.2")) {
		t.Fatal("another client has its own bucket")
	}
	now = now.Add(time.Second) // two tokens back
	allowed := 0
	for range 5 {
		if l.Allow(request("1.1.1.1")) {
			allowed++
		}
	}
	if allowed != 2 {
		t.Fatalf("allowed %d requests after one second, want 2", allowed)
	}
}

func TestLimiterTrustsOnlyTheProxyEntry(t *testing.T) {
	l := NewLimiter(1, 1, true)
	r := request("10.0.0.1")
	r.Header.Set("X-Forwarded-For", "6.6.6.6, 9.9.9.9") // the first entry is whatever the client claimed
	if !l.Allow(r) {
		t.Fatal("first request refused")
	}
	r2 := request("10.0.0.1")
	r2.Header.Set("X-Forwarded-For", "7.7.7.7, 9.9.9.9")
	if l.Allow(r2) {
		t.Fatal("a forged first entry must not get a fresh bucket")
	}
}

func TestLimitAnswers429ButSparesHealth(t *testing.T) {
	l := NewLimiter(0.001, 1, false)
	h := l.Limit(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) }))
	codes := []int{}
	for _, path := range []string{"/api/search", "/api/search", "/healthz"} {
		r := httptest.NewRequest(http.MethodGet, path, nil)
		r.RemoteAddr = "3.3.3.3:1"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		codes = append(codes, w.Code)
	}
	if codes[0] != 200 || codes[1] != 429 || codes[2] != 200 {
		t.Fatalf("codes = %v", codes)
	}
}
