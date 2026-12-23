# CP-CRM-CF-04 — Cloudflare Workers Builds proposal (superseded)

**Status:** Superseded by CP-CRM-CF-04A. Do not connect the Cloudflare Workers GitHub App or configure Workers Builds for APSYNTRACRM.

The CP-CRM-CF-04A architecture keeps GitHub as the source-code and build authority and uses GitHub Actions plus a scoped Cloudflare API token to deliver the validated package to the existing `apsyntracrm` Worker.

The earlier Workers Builds proposal is retained here for historical traceability only. Its GitHub App connection was not successfully saved, and it must not be treated as the active production deployment design.

See [CP-CRM-CF-04A — GitHub Build and Direct Cloudflare Artifact Delivery](CP-CRM-CF-04A-GITHUB-DIRECT-CLOUDFLARE-DEPLOYMENT.md) for the current architecture, workflow, credential requirements, rollback behavior and acceptance criteria.
