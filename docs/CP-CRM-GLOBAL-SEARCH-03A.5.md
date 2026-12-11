# CP-CRM-GLOBAL-SEARCH-03A.5 — IntraCom Native Search

## Objective

Integrate IntraCom discussions as the 21st native Global Search adapter and open the exact selected discussion in the existing read-only CRM detail drawer.

## Production baseline

On 2026-12-11, a signed Work Management production session was used for a unique no-match query against the existing 20-adapter registry. The observation window contained 44 resource entries and 39 Supabase RPC requests; the slowest observed RPC response was 765 ms, and the palette was still searching at 2.63 seconds. The window also included concurrent application refreshes, so 39 is an observed upper-bound count, not an isolated search-only request count. This baseline is recorded to quantify the effect of adding one bounded IntraCom list read.

## Implementation

- Add `intracom-discussions` to the existing auxiliary native-search adapter set.
- Reuse `createIntracomRepository`, `intracom_list_v1`, and its existing `query` plus `sort: relevance` contract.
- Request at most 20 rows and one page per query; preserve the existing global result cap and ranking.
- Use the server-provided `match.excerpt` for the result preview.
- Open the selected record on `#/intracom` and read its thread, visible reply summaries, and resolution summaries with `intracom_detail_v1` in the existing read-only detail drawer.
- Do not route through the ordinary IntraCom feed thread-open handler, which acknowledges the thread as read.
- Keep IntraCom search within its existing Work Management application surface.

## Measurable acceptance criteria

1. The registry contains exactly 21 unique adapters; the existing 20 adapters remain present and are not truncated.
2. IntraCom search calls only `intracom_list_v1`, with the normalized query, relevance sort, a maximum limit of 20, and a null cursor.
3. Search returns the exact thread ID, IntraCom reference, title, status, and matching excerpt, with the existing `#/intracom` route.
4. Selecting a result opens its exact read-only detail drawer through `intracom_detail_v1`.
5. Search and detail inspection issue no write, follow, notification-read, or thread-read command; existing unread state is preserved.
6. Short queries and non-Work-Management scopes make no IntraCom RPC call.
7. Existing search result limit, ranking, workspace switching, notification behavior, and the other 20 adapters remain unchanged.
8. The focused Global Search 03A workflow and the full frontend/Cloudflare release checks pass.

## Delivery constraints

- No database migration, new backend RPC, new dependency, or local setup.
- Reuse the existing signed IntraCom read contracts without changing their permissions or role configuration.
- Keep the GitHub repository public and preserve the serialized Cloudflare Worker release process.
- No gradient descent, model training, fine-tuning, or model-parameter update path is introduced.