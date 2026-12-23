# CP-FRT-TRANSFER-CONFIRMATION-PLAINTEXT-01A

## Objective

Allow Finance to enter **Transfer Confirmation Details** as unrestricted plain text in Fund Tracker request details.

## Behavior

- The textarea accepts ordinary words, sentences, punctuation, and multiline text.
- The content is stored and read back exactly as entered.
- No timestamp, date format, first-line convention, keyword, bank reference, or other prescribed content is required in the text.
- A separate system-generated execution timestamp remains metadata for the existing bank-execution record and 72-hour liquidation deadline.
- Existing approval flow, Finance role behavior, audit event, idempotent replay, and deadline calculation remain unchanged.

## Verification

- Frontend unit test records a one-word confirmation without a user-supplied timestamp and verifies exact readback plus the 72-hour deadline.
- Native and SolidJS browser acceptance use plain text and assert the free-form placeholder.
- Disposable PostgreSQL acceptance accepts plain text, rejects blank details, and retains the existing threshold, replay, and audit assertions.
- Migration source manifest includes the additive function replacement.
