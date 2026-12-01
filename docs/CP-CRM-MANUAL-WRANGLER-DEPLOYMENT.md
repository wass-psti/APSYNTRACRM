# APSYNTRACRM — Production Deployment Procedure

**Status:** GitHub-native build and direct Cloudflare API delivery (CP-CRM-CF-04A)  
**Production URL:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/  
**Existing Worker:** apsyntracrm  
**Cloudflare account:** 521910d64f92c18a0e6e3eb1b2e93c71

## Normal production release

Routine production delivery is appended to the existing frontend validation job in `.github/workflows/apsyntra-frontend.yml` and runs only on `main`. An application-relevant commit merged into `main` triggers the existing frontend workflow. After its full frontend, browser and local Workers checks pass, the same runner runs role-management and Tool Traceability regressions, performs a Wrangler dry run, and deploys through the Cloudflare API using the repository secret `CLOUDFLARE_API_TOKEN`.

Do not perform a separate manual Wrangler upload or Cloudflare dashboard asset upload for normal releases. The workflow uses the existing `npm run deploy:cloudflare:production` entrypoint, pinned Wrangler version, existing `wrangler.jsonc` and curated asset package.

## Production rollback

If a release deploys but its hosted asset acceptance fails, the workflow attempts `wrangler rollback` to restore the preceding Worker version. Verify the workflow rollback result and primary production routes. Cloudflare's dashboard deployment history remains available for manual incident recovery if automated rollback itself fails.

## Existing invariants

- The Worker remains `apsyntracrm` in account `521910d64f92c18a0e6e3eb1b2e93c71`.
- The only production hostname remains `apsyntracrm.watchdog-521.workers.dev`.
- The application remains under `/APSYNTRACRM/`.
- GitHub remains private and owns source, build and release history.
- Cloudflare owns Worker hosting and production delivery.
- Supabase configuration, database state, authentication and existing role behavior remain unchanged.
- No additional Worker, domain, database migration or paid subscription is introduced.

## Current activation prerequisites

- GitHub Actions must be able to start hosted runners. The previous account inspection showed an Actions usage block associated with the zero-dollar Actions budget after included usage was exhausted. This workflow does not modify billing or authorize paid spending.
- Add the Cloudflare token as a GitHub repository Actions secret named `CLOUDFLARE_API_TOKEN`. The token should have Workers Editor permission scoped to the existing `apsyntracrm` Worker only.
- Complete the first successful workflow run and production asset comparison before certifying automatic delivery.
