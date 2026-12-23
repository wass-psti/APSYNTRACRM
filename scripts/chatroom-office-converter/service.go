// Private HTTP wrapper for the qualified legacy Office converter. Linux only.
// This service is reachable solely through a private container binding.
package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

const maxBytes = 20 * 1024 * 1024

// Run the existing converter with a request-owned temporary directory. A
// process group covers the shell, foreground timeout and its descendants.
func runConverter(ctx context.Context, script, format, source, dir string) error {
	cmd := exec.CommandContext(ctx, "/bin/bash", script, format, source, dir)
	cmd.Env = append(os.Environ(), "TMPDIR="+dir, "CHATROOM_OFFICE_PRIVATE_SERVICE=1")
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		err := syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
		if errors.Is(err, syscall.ESRCH) {
			return os.ErrProcessDone
		}
		return err
	}
	cmd.WaitDelay = time.Second
	err := cmd.Run()
	// A timed-out converter can leave descendants after its shell exits.
	if err != nil && cmd.Process != nil {
		_ = syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
	}
	return err
}

func newHandler(script string, deadline time.Duration) http.Handler {
	// One native process at a time per instance. Never queue an unbounded
	// collection of attachments in memory or on the ephemeral filesystem.
	busy := make(chan struct{}, 1)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if r.URL.Path == "/health" && r.Method == http.MethodGet {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		format, matches := strings.CutPrefix(r.URL.Path, "/convert/")
		if !matches {
			http.NotFound(w, r)
			return
		}
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", "POST")
			http.Error(w, "Use POST", http.StatusMethodNotAllowed)
			return
		}
		switch format {
		case "doc", "xls", "ppt", "rtf":
		default:
			http.Error(w, "Unsupported format", http.StatusUnsupportedMediaType)
			return
		}
		if r.Header.Get("Content-Type") != "application/octet-stream" {
			http.Error(w, "Invalid document input", http.StatusUnsupportedMediaType)
			return
		}
		select {
		case busy <- struct{}{}:
			defer func() { <-busy }()
		default:
			http.Error(w, "Converter busy", http.StatusServiceUnavailable)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), deadline)
		defer cancel()
		dir, err := os.MkdirTemp("", "chatroom-native-")
		if err != nil {
			http.Error(w, "Converter unavailable", http.StatusServiceUnavailable)
			return
		}
		defer os.RemoveAll(dir)
		source := filepath.Join(dir, "original."+format)
		file, err := os.OpenFile(source, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			http.Error(w, "Converter unavailable", http.StatusServiceUnavailable)
			return
		}
		// Close the request body on cancellation, including a stalled upload.
		stop := context.AfterFunc(ctx, func() { _ = r.Body.Close() })
		defer stop()
		n, readErr := io.Copy(file, http.MaxBytesReader(w, r.Body, maxBytes))
		closeErr := file.Close()
		if ctx.Err() != nil {
			http.Error(w, "Conversion timed out", http.StatusGatewayTimeout)
			return
		}
		if readErr != nil || closeErr != nil || n == 0 {
			http.Error(w, "Invalid document input", http.StatusUnprocessableEntity)
			return
		}
		err = runConverter(ctx, script, format, source, dir)
		if ctx.Err() != nil {
			http.Error(w, "Conversion timed out", http.StatusGatewayTimeout)
			return
		}
		if err != nil {
			var exit *exec.ExitError
			if errors.As(err, &exit) {
				switch exit.ExitCode() {
				case 3, 4:
					http.Error(w, "Document cannot be previewed", http.StatusUnprocessableEntity)
					return
				case 5:
					http.Error(w, "Conversion timed out", http.StatusGatewayTimeout)
					return
				}
			}
			http.Error(w, "Converter unavailable", http.StatusServiceUnavailable)
			return
		}
		output, err := os.Open(filepath.Join(dir, "preview.pdf"))
		if err != nil {
			http.Error(w, "Invalid preview", http.StatusBadGateway)
			return
		}
		defer output.Close()
		pdf, err := io.ReadAll(io.LimitReader(output, maxBytes+1))
		if err != nil || len(pdf) > maxBytes || !bytes.HasPrefix(pdf, []byte("%PDF-")) {
			http.Error(w, "Invalid preview", http.StatusBadGateway)
			return
		}
		if ctx.Err() != nil {
			http.Error(w, "Conversion timed out", http.StatusGatewayTimeout)
			return
		}
		w.Header().Set("Content-Type", "application/pdf")
		_, _ = w.Write(pdf)
	})
}

func main() {
	server := &http.Server{
		Addr:              ":8080",
		Handler:           newHandler("/usr/local/bin/convert-legacy-office.sh", 35*time.Second),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      40 * time.Second,
		IdleTimeout:       10 * time.Second,
		MaxHeaderBytes:    4096,
	}
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		os.Exit(1)
	}
}
