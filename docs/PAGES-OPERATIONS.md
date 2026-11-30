# GitHub Pages Operations — RETIRED

**Status:** RETIRED for APSYNTRA CRM on 30 November 2026.

APSYNTRA CRM no longer uses GitHub Pages for production hosting. The repository's Pages deployment is retired; do not re-enable Pages for this repository.

## Canonical production entry point

[https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/](https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/)

## Delivery architecture

- GitHub repository `wass-psti/APSYNTRACRM` remains private and authoritative for source code and history.
- GitHub Actions validates changes on `main` and hands the exact validated commit to the Cloudflare production release workflow.
- Cloudflare Worker `apsyntracrm` is the sole APSYNTRA CRM production frontend.
- Existing Supabase Auth, PostgreSQL, Storage, Edge Functions and RLS remain unchanged except for CRM-specific redirect destinations.
- The shared Supabase Site URL remains assigned to Watchdog Automation Work Management. This retirement applies only to the APSYNTRACRM repository, not the separate Work Management Pages deployment.

Historical acceptance records may contain the previous GitHub Pages URL. Those references describe the environment used at the time and are not current production instructions.
