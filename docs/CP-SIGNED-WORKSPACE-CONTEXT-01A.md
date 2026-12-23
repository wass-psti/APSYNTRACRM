# CP-SIGNED-WORKSPACE-CONTEXT-01A: signed workspace read recovery

A successful signed context RPC can become obsolete before the browser consumes its result. Same-scope board refreshes should not reset workspace authority. Real workspace selection, changed identity, and denied access must still discard obsolete state.

## Contract

- Same-scope shell refreshes share in-flight work and keep the workspace context generation intact. Board snapshots are still freshly invalidated. Preference storage remains a hint, and confirmed selection is still a server mutation with a separate readback.
- Context conflicts, account/session changes, authoritative workspace changes, and RPC denials are distinct. Only a local generation conflict gets one bounded fresh read. The actor, token and intended workspace must remain stable. Initial startup can recover only if it confirms the same valid workspace twice.
- Native context and board resolution remain paired. An authoritative board denial is not retried, even if its parallel context read was invalidated. An obsolete pair never lands in another workspace.
- Fund Tracker company-profile readback and TradeLink Analytics use the shared context reader. No mutation is replayed. Material Sourcing’s verified post-write refresh evicts board data without invalidating workspace authority. Unknown RPCs retain conservative invalidation until their contracts are reviewed.
- Recent context checks are bounded, local-only, and shown through the existing authorized Settings diagnostics. They contain outcome, source, timing and invalidation class, not user/workspace IDs, tokens or payloads. Ordinary sign-out and workspace selection retain their existing authorization semantics.

## Qualification

Run shared context and startup tests, the synthetic two-tab Chromium scenario, full frontend validation, then signed hosted acceptance on desktop and compact layouts. Confirm zero automatic writes, wrong-workspace commits and stale error banners. Keep genuine role and post-write verification separate from synthetic evidence. No migration, RLS, role, or dependency changes.
