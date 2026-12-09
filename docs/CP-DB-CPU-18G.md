# CP-DB-CPU-18G — Avatar hydration request deduplication

**Objective:** reduce avoidable Supabase Storage and PostgreSQL work caused by repeated profile-avatar hydration during application renders.

## Production evidence

The observed production window on 2026-12-09 contained:
- approximately 800 avatar-signing requests across two browser contexts in 20 minutes;
- eight repeated avatar object paths, with individual paths requested up to 64 times;
- a one-minute Storage request peak of 229 requests.

The existing renderer restarted avatar hydration on every render. It removed the image source and requested a signed URL again even when the same image was already loading or loaded. The signed-URL cache stored completed responses but did not share requests that were still in flight. Rapid renders therefore duplicated signing requests and image fetches.

## Implementation

1. Keep per-image hydration state keyed by the immutable avatar object path and user ID.
2. Reuse an existing in-flight image hydration on subsequent renders.
3. Keep successfully loaded images intact instead of removing and reloading their source.
4. Apply a short retry delay after a failed image load so repeated renders do not immediately repeat a failed request.
5. Deduplicate concurrent signed-URL requests by immutable object path in the shared avatar client.
6. Preserve the existing signed URL lifetime, path validation, Storage bucket, Auth client, profile ownership behavior and fallback initials.

## Acceptance criteria

- Repeated renders during one image load issue exactly one signed-URL request per image node.
- Repeated renders after a successful load issue zero additional signed-URL requests and do not clear the image source.
- Concurrent callers requesting the same immutable object path share one Storage signing request.
- A changed avatar path invalidates the old image hydration and loads the new image.
- Stale image responses cannot overwrite a newer avatar path.
- Failed image loads retain initials and are not retried on every render.
- Existing profile-avatar and member-avatar regression tests pass.
- Production observation shows at least 90% fewer duplicate signing requests per stable avatar path under the previously observed repeated-render workload.
- Database CPU and Storage request rates are measured after release; no fixed CPU reduction is claimed until the production metric confirms it.

## Scope boundaries

No database migration, table/index change, RPC change, RLS change, role or permission change, bucket visibility change, authentication change, or signed URL lifetime change is introduced. The implementation contains no model training, gradient descent, backpropagation or model-parameter update path.
