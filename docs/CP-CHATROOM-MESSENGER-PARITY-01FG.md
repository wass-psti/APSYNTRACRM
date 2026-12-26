# M6–M7 — Conversation mute and unread reminders

Messenger's [notification documentation](https://fb.workplace.com/help/messenger-app/330627630326605) confirms per-conversation, time-bounded mute. The five duration options are documented by the [Messenger walkthrough](https://www.youtube.com/watch?v=E7Q22YH1ghA); Mark as unread is a private follow-up reminder, not reversal of delivered or read receipts. Current signed Messenger visual parity is not asserted.

- The same signed batched conversation list projects the requesting participant's mute deadline, unread reminder and preference version. No new per-row read, background polling or expiry job.
- Mute hides Chatroom alerts from the central Notification inbox, not messages or the actual unread count; group messages, reactions and mention history continue to arrive. A finite mute expires automatically by the database-assigned deadline. The UI offers 15 minutes, 1 hour, 8 hours, 24 hours and until unmuted.
- Mark as unread adds a personal dot and includes the conversation in Unread; opening it or clearing the reminder removes only the personal marker. Existing delivered/read receipts remain monotonic and unchanged by preference actions.
- One existing conversation lock and revision guard serialize changes; stale requests return PT409. Same-state indefinite mute and unread retries do not write. Other members' preferences remain private.
- Test legacy capability gating, expiry, signed personal persistence, cross-session synchronization, genuine unread counts, no extra timeline reads, zero duplicate message rows, desktop/mobile/light/dark and 11 production checks. Production migration remains inactive until tested and explicitly approved.
