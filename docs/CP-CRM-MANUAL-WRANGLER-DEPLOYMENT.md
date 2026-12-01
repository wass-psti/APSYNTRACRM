# APSYNTRACRM — Legacy Manual Wrangler Deployment Procedure

**Status:** Superseded by CP-CRM-CF-04  
**Production URL:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/  
**Existing Worker:** apsyntracrm  
**Cloudflare account:** 521910d64f92c18a0e6e3eb1b2e93c71

Routine production deployment is now owned by Cloudflare Workers Builds, connected to the private GitHub repository `wass-psti/APSYNTRACRM` and listening to `main`.

Do not use manual Wrangler deployment for normal releases. The npm command `npm run deploy:cloudflare:production` remains in the repository because Workers Builds invokes it as its deploy command; it is not a separate routine release process.

## Normal production release

1. Merge the reviewed change into `main`.
2. Cloudflare Workers Builds installs locked dependencies.
3. The configured package, role-management, Tool Traceability and local Workers runtime checks execute.
4. Only a successful pre-deployment build invokes the guarded Wrangler deploy entrypoint.
5. Verify the active Worker version and hosted production behavior.

See [CP-CRM-CF-04 — GitHub-Native Cloudflare Workers Builds](CP-CRM-CF-04-WORKERS-BUILDS.md) for the canonical build configuration and acceptance evidence.

## Emergency rollback

If a deployment passes pre-deployment checks but fails hosted acceptance:

1. Open Cloudflare Workers & Pages.
2. Select the existing `apsyntracrm` Worker.
3. Open Deployments and identify the last known-good version recorded before the failed release.
4. Use Cloudflare's rollback action to restore that version.
5. Verify the Worker URL, application index and core application behavior.
6. Record the failed commit, failed build, restored version and hosted verification result.

Rollback is an exceptional recovery action, not a routine deployment method. Do not delete the Worker, replace its hostname, or create another production service during rollback.

## Preserved release invariants

- The Worker name and account remain `apsyntracrm` and `521910d64f92c18a0e6e3eb1b2e93c71`.
- The production hostname and application path remain unchanged.
- `wrangler.jsonc` and `scripts/package-cloudflare-assets.mjs` remain the runtime and public-asset sources of truth.
- Supabase configuration, database state, authentication and application permissions remain unchanged.
- No new domain, Worker, database migration or GitHub Actions billing plan is required.
