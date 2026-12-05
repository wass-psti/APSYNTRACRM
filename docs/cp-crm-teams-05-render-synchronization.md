# CP-CRM-TEAMS-05 — Render and synchronization investigation

Status: VERIFIED — implementation deployed and read-only actual-account synchronization accepted on 2026-12-04. Create/add-member mutation stability verified in isolated Chromium; no actual organizational records modified.

## Evidence and root causes

The supplied screenshots show unavailable and populated organizational states, not a network timeline. The accessible signed Chromium tab initially showed 43 directory rows, zero teams (different observed state from the supplied seven-team screenshot); no user-created team was modified. A read-only visibility/manual synchronization probe observed 43 rows at start, one host replacement, three dialog replacements, zero rows at 2759 ms and restored 43 rows at 5432 ms. The visible directory was interrupted for about 2.67 s without a mutation. Resource Timing did not expose RPC names; no specific network timing is inferred from it.

- Controller load clears snapshot and renders a skeleton even for ordinary reconciliation. Mutation clears snapshot a second time before the write and readback. Each render replaced host.innerHTML, discarding focus, menu nodes and scroll.
- Shared reconcilePlatformSync calls load then global render; refreshSignedCrmRole can independently render on completion. Unlike other native hosts, Teams was not preserved by the application shell.
- PlatformSync uses focus/visibility/manual/reconnect, board invalidation hints and periodic polling (30 s fallback, 90 s realtime reconciliation; 3 s focus cooldown). These are existing signed checks, not proof of a Teams-specific broadcast. Heartbeats patch the indicator in place. No new scheduler is needed.
- Teams and department reference RPCs were unknown to DomainApi and invalidated unrelated board/context caches before execution; organizational mutation also lacked explicit domain classification. This can invalidate overlapping signed reads; exact causal correlation to the user's particular mutation is not established.
- Load and mutation generations were separate; background responses could overwrite later mutation state or cause temporary unavailability. Unmount did not protect every continuation. Focused search also deferred ordinary synchronization under the global edit guard.
- Department enrichment invokes existing native directory and catalog reads; this can add latency but remains canonical and authorized. Signed preflight, CAS revision, receipt and actual readback remain required. No optimistic success or artificial delay.
- Add-users search excluded existing members without explaining an empty result. Per-person membership scans repeatedly traversed the roster.

## Correction and acceptance criteria

1. Preserve the mounted Teams host only in the same signed actor/workspace/route. Clear on navigation, invalidation, login or workspace transition.
2. Keep last verified data while saving or refreshing; show a polite in-place status; only replace changed header/sidebar/detail regions. No identical-snapshot DOM replacement. Preserve focus/caret and scroll across changed regions; separate modal mounting prevents loss of unsaved forms.
3. Single-flight refresh, operation-generation checks before/after awaits, suppress stale results and defer background reads during edits. Confirmed transport errors may retain same-scope last verified data; denial/invalid signed response clears it. Never replay writes.
4. Exact known-read classification and domain-only mutation classification for organizational Teams; retain distinct pre/post snapshot requests. Production catalog inspection verified STABLE organizational and employee-department snapshots, and confirmed legacy snapshot source is STABLE (not deployed). The canonical department catalog snapshot is VOLATILE and lazily invokes its existing initialization helper: classify it as a domain operation, not a retryable/coalesced read. Preserve existing authorization and department reference logic.
5. Add clear empty picker feedback and indexed membership lookup.
6. Verify focused tests and real Chromium fixture, mainline release and hosted fingerprints, then read-only actual-account sync probe. No existing team/member/department writes for this investigation unless separately authorized.

No new role, permission, schema, package, polling loop, or model training is introduced.

## Review refinement
A read finishing after an editor opens must not advance the form's revision. Valid background results are deferred in that case; authoritative denial discards stale modal state. Reject older same-scope revisions, skip even markup generation and scroll capture for identical view state, and test both create and add-member delayed readbacks in Chromium. Restore modal-origin focus where available.

## Principal release integration
Initial principal workflow 47331935996 failed five tests: two source-structure assertions for Teams route and login cleanup, plus three pre-existing CP-SHELL-02 dashboard fixtures. The approved branch revision 84abd08, merge 74470b4, and Teams revision a411a26 all have exactly the same renderer SHA-256 828bb8b1b68bd9a5a5f11955b1080e12a88365905872f8629cbddf0502674038. The test baseline was stale; align it with that already merged renderer and provide an inert empty authorized application list to the two pure-renderer tests. No dashboard runtime or access behavior changed; preserve all test assertions and add dashboard search assertions. Teams source assertions now check the actual navigation-generation guard and retained TimeTracker cleanup.


## Final release and acceptance — 2026-12-04

- Runtime revision: `444b36236213e400b03862ad66ebe67dbd551ad2` (public main). Focused workflow [47333021268](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47333021268): both jobs successful; 28 tests passed; eight browser render-stability assertions passed. The intermediate harness reused a resolved gate on its second mutation; reset the callback and bounded the waits, then reran successfully.
- Principal workflow [47332915488](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47332915488) passed but deployment was correctly superseded by the test-only commit. Exact-current-main dispatch [47333262939](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47333262939) passed all eight jobs; frontend 4586 passed, zero failed, two skipped, plus separate 57/57 and 49/49 groups. Existing Worker deployment and hosted post-deployment acceptance succeeded. Cloudflare version `2bc238ca-cc60-455c-b4ce-c8997861a26f`.
- Independent cache-bypassed SHA-256 matches to the exact deployed revision (all five changed runtime assets plus unchanged Teams client):

| Runtime asset | SHA-256 |
|---|---|
| frontend/app.js | 3543217ae4c91ff18f7eff0e32e2937307600b2fa518eebc466cead222da0fae |
| frontend/data.js | a46bfc3cf6e47a5e81fc714ff1a16f3c8f1bbf79ba814c010e4d003d99ff2462 |
| frontend/teams/teams-controller.js | bba971215e96ad8e2eb967e8f27bd875d46fe966e8f89ff03389ed9a4a4c90ad |
| frontend/teams/teams-ui.js | 2c6e240ed18b5b6d23a4860ac670e693915b1035fcbbb479043a37a8ca2dff9d |
| frontend/teams/teams.css | 2bfbb7285bc9e07b691e83e2c6409d9009647e1db9d7d3ede040812f2db03d93 |
| frontend/teams/teams-client.js | 65a1b639f3d29ba565bab5dc60e5771c985925a6d88f54bea379f542b888e31c |

### Signed production browser comparison

Reloaded the existing authorized Chromium Teams tab against the deployed Worker. It returned 43 directory rows and seven teams. A read-only manual authoritative refresh transitioned synchronized → synchronizing at 24 ms → synchronized at 3724 ms. The observer recorded no host replacements, no dialog replacements, minimum 43 rows, unchanged search focus/caret (0), and unchanged table scroll (100 px). The before-release probe had one host replacement, three dialog replacements and a 2.67-second empty directory interval. The probes are comparable for the visible reconciliation defect, not a controlled network-latency benchmark. Observer removed and original scroll/focus/front window restored.

Production read-only database inspection returned seven teams, five memberships and 24 audit records. No team creation, membership change, department change, database migration, role or permission update was performed in this checkpoint. Actual production write replay and physical-device mutation testing were not performed; both mutation paths, delayed readbacks, and identical subsequent refresh behavior were verified in disposable Chromium fixtures. Resource Timing did not establish exact RPC latency or prove a Teams-specific broadcast. No further code change is justified by the passing scoped acceptance; reopen only upon reproducible contrary evidence.
