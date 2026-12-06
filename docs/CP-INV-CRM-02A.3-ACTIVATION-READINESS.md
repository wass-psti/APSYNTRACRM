# CP-INV-CRM-02A.3 — activation readiness

## Verified baseline and candidate
- PR #1151 merged 5cffa08dafda9a0f70b2db7c1ad920ea6d025178. Its 12 push workflows are terminal, 11 passed; the existing FuelTrans count-read assertion (7 != 6) matches run 47609189249. Concurrent CRM frontend baseline cf4504c7fa3b6e4ddc3d20fd99e697eaeb880d93 and formatter correction ee325c1aa4fda5344d076674c4e062813acc6dfe are preserved.
- Production read-only baseline: 403 applied ledger entries, latest 20261205153336; 6227 catalog identities, SHA-256 4db9c9898cde9a85cc761293409f6ae31f2a09223a1513fa08a890df82370c43. Inventory schema absent.
- Certified migration 20261206053624_cp_inv_crm_02a_inventory_foundation.sql, 18328 bytes, SHA-256 9b1be8b5348f03137225146e44434d3f8941e40876d5ae748e3545aadebfe9bc, Git blob ef93ade2a0634e61f0840a074c3f220d5531f1d0.
- Disposable replay 47615683273, job 145975181955, artifact 15973885242: PASS. Expected expanded post-Inventory catalog: 6376 identities, SHA-256 ff5c68d0bc1884b4a5e0372db25a167800530765225479da59086458b46f918c. Existing application scope plus Inventory, captured before fixture writes. No production activation yet.

## Native frontend
The existing signed DomainApi is passed by the Inventory host; calls and receipts are scoped to the current host and abort signal. The native renderer uses the existing design primitives, shadow root and theme lifecycle; the standalone Next.js preview remains explicitly synthetic. Item, reference, archive and pagination operations use four registered RPCs; no stock transaction writes. Search/export apply to loaded records and are explicitly labeled. Missing backend and errors do not fall back to demo data. The native host browser test uses a deterministic transport fixture through DomainApi, not a production account; real SQL acceptance is separate.

## Corrective evidence
Initial integrated revision 1a1643ee0fd81b7cc162a2ddf3a0a7abd6747ec3: 46/55 PR workflows passed, nine failed. Native workflow 47616377772 passed unit, typecheck, static build/preview browser, production package and targeted CRM contracts before native Chromium timed out resolving the Category selector. Eight other workflows failed importing React from the shared host adapter in dependency-free test environments. Explicit native select labels, duplicate-error classification, immediate company-filter invalidation and dependency-free extraction of the injected React host factory address these findings. Runtime adapter keeps the existing exports and identical factory behavior. No new dependencies, permissions, roles or database changes.

## Release gate
Re-run exact candidate tests and all applicable CI. Preserve only the registered migration version during controlled activation; do not use a blanket push or manually modify historical migration records. Capture post-activation count and fingerprint, then perform hosted delivery and actual signed-account acceptance. Production writes, native frontend merge/deployment and operational acceptance remain pending until their evidence gates pass.
