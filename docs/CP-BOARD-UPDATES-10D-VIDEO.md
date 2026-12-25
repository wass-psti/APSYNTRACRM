# M10D — Timed video annotation (verified reference subset)

On a private one-member Monday.com QA board, an eight-second synthetic MP4 was uploaded through the item Files gallery. At 00:04, Comment paused playback, inserted a numbered frame pin at the center and an avatar marker on the timeline, and opened the editor. A saved comment appeared as one item Update and one original-file thread; its timestamp sought back from 00:00 to 00:04. The copied comment link reopened the correct asset and saved annotation. Selecting the timestamp after reopening returned to the exact frame. The temporary board was deleted, with no operational data or team notifications.

A two-page synthetic PDF was also uploaded. Both attempts to open the actual reference preview showed “Could not load PDF”. The PDF Comment affordance was visible, but page placement and persistence could not be verified. PDF annotation is deliberately excluded from this video candidate; the existing PDF preview is unchanged.

## Implementation
- Native MP4/WebM player, play/pause, seek, normalized frame pin, current-time annotation, and timeline markers behind the existing Files preview; playback and comments are lazy and use the already verified Storage bytes.
- Add optional integer milliseconds to existing private file-comment rows, only for a root pin on a video. The same scoped and idempotent v2 signed mutation owns the pin, timestamp, canonical rich Update, attachment and mention writes. No second comment or duplicate media upload. Old image/general comments still work unchanged.
- The existing deep link resolves the requested canonical root and then seeks once media metadata is ready. Viewer access remains read-only. Rich replies use the existing composer.
- Candidate SQL is not a production ledger migration until signed disposable acceptance verifies the exact change.
- Acceptance: desktop/mobile light/dark, one signed write, conflict and invalid input rejection, correct timestamp after reload and deep link, exact Storage bytes, unchanged access, all CI and eleven hosted checks.
