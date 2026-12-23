package main

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func script(t *testing.T, source string) string {
	t.Helper()
	name := filepath.Join(t.TempDir(), "convert.sh")
	if err := os.WriteFile(name, []byte(source), 0700); err != nil {
		t.Fatal(err)
	}
	return name
}

func convert(handler http.Handler, format, mime string, input []byte) *httptest.ResponseRecorder {
	r := httptest.NewRequest("POST", "/convert/"+format, bytes.NewReader(input))
	r.Header.Set("Content-Type", mime)
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	return w
}

func TestFormatsAndCleanup(t *testing.T) {
	root := t.TempDir()
	t.Setenv("TMPDIR", root)
	h := newHandler(script(t, `set -eu
[ "$(cat "$2")" = original ]
[ "$TMPDIR" = "$3" ]
[ "$CHATROOM_OFFICE_PRIVATE_SERVICE" = 1 ]
printf '%%PDF-1.7\nfixture' > "$3/preview.pdf"
`), time.Second)
	for _, format := range []string{"doc", "xls", "ppt", "rtf"} {
		w := convert(h, format, "application/octet-stream", []byte("original"))
		if w.Code != 200 || w.Body.String() != "%PDF-1.7\nfixture" || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s: %d %s", format, w.Code, w.Body)
		}
	}
	assertNoRequests(t, root)
}

func assertNoRequests(t *testing.T, root string) {
	t.Helper()
	files, err := filepath.Glob(filepath.Join(root, "chatroom-native-*"))
	if err != nil || len(files) != 0 {
		t.Fatalf("request files left behind: %v %v", files, err)
	}
}

func TestInputAndNativeFailures(t *testing.T) {
	for _, tc := range []struct {
		name, format, mime, command string
		input                       []byte
		want                        int
	}{
		{"format", "pdf", "application/octet-stream", "exit 0", []byte("x"), 415},
		{"mime", "doc", "text/plain", "exit 0", []byte("x"), 415},
		{"empty", "doc", "application/octet-stream", "exit 0", nil, 422},
		{"oversize", "doc", "application/octet-stream", "exit 0", make([]byte, maxBytes+1), 422},
		{"invalid", "doc", "application/octet-stream", "exit 3", []byte("x"), 422},
		{"native error", "doc", "application/octet-stream", "exit 4", []byte("x"), 422},
		{"native timeout", "doc", "application/octet-stream", "exit 5", []byte("x"), 504},
		{"unavailable", "doc", "application/octet-stream", "exit 127", []byte("x"), 503},
		{"no output", "doc", "application/octet-stream", "exit 0", []byte("x"), 502},
		{"non-pdf", "doc", "application/octet-stream", `printf html > "$3/preview.pdf"`, []byte("x"), 502},
		{"oversize output", "doc", "application/octet-stream", `truncate -s 20971521 "$3/preview.pdf"`, []byte("x"), 502},
	} {
		t.Run(tc.name, func(t *testing.T) {
			root := t.TempDir()
			t.Setenv("TMPDIR", root)
			h := newHandler(script(t, tc.command), time.Second)
			w := convert(h, tc.format, tc.mime, tc.input)
			if w.Code != tc.want {
				t.Fatalf("got %d want %d", w.Code, tc.want)
			}
			assertNoRequests(t, root)
		})
	}
}

func TestDeadlineAndCancellation(t *testing.T) {
	for _, clientCancel := range []bool{false, true} {
		root := t.TempDir()
		t.Setenv("TMPDIR", root)
		// GNU timeout --foreground matches the adapter's process group mode.
		name := script(t, `timeout --foreground 30s sleep 30`)
		deadline := 80 * time.Millisecond
		if clientCancel {
			deadline = 30 * time.Second
		}
		h := newHandler(name, deadline)
		ctx, cancel := context.WithCancel(context.Background())
		r := httptest.NewRequest("POST", "/convert/doc", strings.NewReader("original")).WithContext(ctx)
		r.Header.Set("Content-Type", "application/octet-stream")
		if clientCancel {
			time.AfterFunc(80*time.Millisecond, cancel)
		}
		w := httptest.NewRecorder()
		start := time.Now()
		h.ServeHTTP(w, r)
		cancel()
		if w.Code != 504 || time.Since(start) > 2*time.Second {
			t.Fatalf("deadline/cancel: %d %v", w.Code, time.Since(start))
		}
		assertNoRequests(t, root)
	}
}

func TestBusyAndHealth(t *testing.T) {
	root := t.TempDir()
	t.Setenv("TMPDIR", root)
	h := newHandler(script(t, `touch "$TMPDIR/started"; sleep 1; exit 3`), 3*time.Second)
	done := make(chan struct{})
	go func() {
		defer close(done)
		convert(h, "doc", "application/octet-stream", []byte("original"))
	}()
	defer func() { <-done }()
	until := time.Now().Add(900 * time.Millisecond)
	for {
		files, _ := filepath.Glob(filepath.Join(root, "chatroom-native-*", "started"))
		if len(files) == 1 {
			break
		}
		if time.Now().After(until) {
			t.Fatal("native process did not start")
		}
		time.Sleep(5 * time.Millisecond)
	}
	if w := convert(h, "doc", "application/octet-stream", []byte("second")); w.Code != 503 {
		t.Fatalf("busy: %d", w.Code)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/health", nil))
	if w.Code != 204 {
		t.Fatalf("health: %d", w.Code)
	}
}

func TestRoutes(t *testing.T) {
	h := newHandler(script(t, "exit 0"), time.Second)
	for _, tc := range []struct {
		method, path string
		status       int
	}{
		{"GET", "/", 404}, {"GET", "/convert/doc", 405}, {"POST", "/convert/doc/extra", 415},
	} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(tc.method, tc.path, nil))
		if w.Code != tc.status {
			t.Fatalf("%s %s: %d", tc.method, tc.path, w.Code)
		}
	}
}

func TestCancellationTerminatesChild(t *testing.T) {
	root := t.TempDir()
	t.Setenv("TMPDIR", root)
	h := newHandler(script(t, `sleep 30 &
child=$!
printf '%s' "$child" > "$TMPDIR/child-pid"
wait "$child"
`), 5*time.Second)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan int, 1)
	go func() {
		r := httptest.NewRequest("POST", "/convert/doc", strings.NewReader("original")).WithContext(ctx)
		r.Header.Set("Content-Type", "application/octet-stream")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		done <- w.Code
	}()
	var pid int
	until := time.Now().Add(2 * time.Second)
	for time.Now().Before(until) {
		files, _ := filepath.Glob(filepath.Join(root, "chatroom-native-*", "child-pid"))
		if len(files) == 1 {
			b, _ := os.ReadFile(files[0])
			pid, _ = strconv.Atoi(string(b))
			if pid > 0 {
				break
			}
		}
		time.Sleep(10 * time.Millisecond)
	}
	if pid <= 0 {
		t.Fatal("child did not start")
	}
	cancel()
	select {
	case status := <-done:
		if status != 504 {
			t.Fatalf("cancel: %d", status)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("cancellation stalled")
	}
	until = time.Now().Add(2 * time.Second)
	for time.Now().Before(until) {
		stat, err := os.ReadFile("/proc/" + strconv.Itoa(pid) + "/stat")
		// A killed orphan can be briefly present as a zombie until init reaps it.
		if os.IsNotExist(err) || strings.Contains(string(stat), ") Z ") {
			assertNoRequests(t, root)
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("native child still running after cancellation")
}
