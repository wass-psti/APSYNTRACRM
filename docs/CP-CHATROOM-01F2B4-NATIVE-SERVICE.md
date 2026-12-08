# CP-CHATROOM-01F.2B.4 — private native HTTP service candidate

The candidate wraps the pinned AMD64 Gotenberg/LibreOffice primitive in a
standard-library Go HTTP service. Production Worker configuration is unchanged.
There is no provisioned container, public conversion route or billing change.
The image retains the base's non-root user and tini entrypoint. Go is a build-time
tool only; the runtime has no added dependency modules or training mechanism.

The internal port is 8080. GET /health checks readiness. POST /convert/doc,
/convert/xls, /convert/ppt and /convert/rtf accept raw document bytes only and
return transient PDF. The service owns one bounded conversion and a private
per-request temporary directory. Existing import filters, size guards and
standalone timeout behavior are preserved. Service mode scopes the adapter's
scratch files and uses foreground timeout for process-group cancellation.

Disposable CI uses the previously qualified image, synthetic fixtures, no
published ports, network none, read-only root and 2 CPU / 2 GiB limits. The Go
process tests use synthetic commands; the separate HTTP suite uses the actual
native adapter. Encrypted legacy files, Cloudflare cold startup, provider
cancellation propagation, production capacity, and genuine signed acceptance
remain separate operational gates. Activate only within approved entitlement
and expenditure.

Run only in disposable Linux AMD64 CI with Go and Docker:

    bash scripts/chatroom-office-converter/qualify-service.sh
