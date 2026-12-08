//go:build nativecontainer

package main

import (
	"bytes"
	"crypto/sha256"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestNativeHTTP(t *testing.T) {
	const base = "http://127.0.0.1:8080"
	const limit = 20 * 1024 * 1024
	client := &http.Client{Timeout: 40 * time.Second}
	ready := false
	for i := 0; i < 100; i++ {
		r, err := client.Get(base + "/health")
		if err == nil {
			ready = r.StatusCode == 204
			r.Body.Close()
		}
		if ready {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if !ready {
		t.Fatal("private converter readiness failed")
	}
	send := func(format string, input []byte, status int) {
		t.Helper()
		r, err := client.Post(base+"/convert/"+format, "application/octet-stream", bytes.NewReader(input))
		if err != nil {
			t.Fatal(err)
		}
		defer r.Body.Close()
		body, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
		if err != nil || r.StatusCode != status {
			t.Fatalf("%s: status %d want %d error %v", format, r.StatusCode, status, err)
		}
		if status == 200 && (r.Header.Get("Content-Type") != "application/pdf" || len(body) > limit || !bytes.HasPrefix(body, []byte("%PDF-"))) {
			t.Fatal("invalid native PDF")
		}
	}
	for _, name := range []string{"word.doc", "sheet.xls", "slides.ppt", "rich.rtf"} {
		t.Run(name, func(t *testing.T) {
			path := filepath.Join("/fixtures", name)
			input, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			before := sha256.Sum256(input)
			send(filepath.Ext(name)[1:], input, 200)
			after, err := os.ReadFile(path)
			if err != nil || sha256.Sum256(after) != before {
				t.Fatal("original fixture changed")
			}
		})
	}
	for _, format := range []string{"doc", "xls", "ppt", "rtf"} {
		t.Run("malformed-"+format, func(t *testing.T) { send(format, []byte("synthetic invalid document"), 422) })
	}
	// These pinned upstream test files are genuinely password-encrypted,
	// not malformed stand-ins. Never supply a password to the converter.
	for _, format := range []string{"doc", "xls", "ppt"} {
		t.Run("encrypted-"+format, func(t *testing.T) {
			path := filepath.Join("/fixtures", "encrypted."+format)
			input, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			before := sha256.Sum256(input)
			send(format, input, 422)
			after, err := os.ReadFile(path)
			if err != nil || sha256.Sum256(after) != before {
				t.Fatal("encrypted original fixture changed")
			}
		})
	}
	send("pdf", []byte("unsupported"), 415)
	send("doc", nil, 422)
	send("doc", make([]byte, limit+1), 422)
	word, err := os.ReadFile("/fixtures/word.doc")
	if err != nil {
		t.Fatal(err)
	}
	if len(word) < 512 {
		t.Fatal("fixture unexpectedly short")
	}
	send("xls", word, 422)
	send("doc", word[:512], 422)
	for i := 0; i < 20; i++ {
		files, err := filepath.Glob("/tmp/chatroom-native-*")
		if err == nil && len(files) == 0 {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("native request temporary files remained")
}
