# CP-TL-QUOTATION-APPROVAL-01B.2 — signed review dispatcher candidate

Non-activated. Run only after 01B.1 in disposable PostgreSQL.

The existing private signed review RPC delegates captured quotation plans to
the multi-approver core. First decisions atomically update document state,
board synchronization metadata and activity. Approval evidence checks the
actual revision assignments. The existing repeat-validation RPC accepts the
new stage identifiers; original evidence and request-id retries remain in
the original ledgers. Unplanned revisions continue to use legacy behavior.

The fixture captures a plan internally on an otherwise legacy signed-created
quotation and then uses the existing public signed RPC for every approval.
It exercises 3-, 4-, and 1-review completion, legacy-stage denial, an
unassigned creator, replay, repeated validation after approval and board
timestamp consistency. This is not a hosted transaction and does not claim
automatic plan capture. No production account identifiers or migration
registration are included.

Remaining before activation: automatic capture and initial state in save
and submission (including zero-approval route), trusted configuration,
rejection, revision history and assigned-document/notification read models,
UI/PDF contracts, concurrency across independent sessions and combined
regression/hosted acceptance. Do not activate either candidate separately.
