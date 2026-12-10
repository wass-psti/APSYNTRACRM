# CP-TL-USE-TIME-01 + CP-TL-REACT-01

## Objective

Make the TradeLink document repository workspace-wide for signed-in TradeLink users, keep its existing live synchronization, standardize timestamp presentation on Philippine Time, and move revision/approval history onto the shared CRM React host.

## Implementation

1. **Shared repository visibility**
   - Remove the obsolete creator/reviewer row partition from the paginated tl03_documents_query RPC.
   - Keep the existing signed workspace read gate, workspace predicate, soft-delete filter, archive filters, and manager-only hidden-document behavior.
   - Keep the public RPC wrapper and its existing execution grants unchanged.
   - Use the same shared read path for direct document selection and global search. Do not silently fall back to an assigned-only result set.

2. **Philippine Time**
   - Keep persisted database timestamps unchanged.
   - Render TradeLink timestamps in Asia/Manila and identify the timezone in labels/tooltips.
   - Interpret date-only filters and presets as Philippine calendar dates, with inclusive day selection and an exclusive next-day upper boundary.

3. **Synchronization**
   - Retain the existing board Realtime broadcast and reconcilePlatformSync refresh path.
   - A broadcast refreshes the current shared repository page; no new polling loop is introduced.

4. **React modernization**
   - Mount the revision history and approval summary through mountCrmReactHost and the existing CRM runtime provider.
   - Keep a static fallback visible until React is ready, and restore it if bundle loading fails.
   - Keep existing document actions, revision navigation, and manager/creator-only PDF printing semantics.

## Preserved behavior

- Repository visibility remains scoped to active signed-in TradeLink workspace members.
- No role definitions, RLS policies, database grants, write RPCs, or manager bulk-action permissions are changed.
- Hidden and deleted document behavior remains unchanged.
- Existing revision-aware save/recovery and approval workflows remain unchanged.
- The GitHub repository remains public.
- No gradient descent, model training, fine-tuning, or parameter-update path is introduced.

## Measurable acceptance criteria

- A signed non-manager TradeLink user with no created or assigned records can retrieve every active, visible document in the workspace.
- Keyset pagination returns all rows without duplication or omission.
- Manager-hidden documents remain excluded from ordinary users and visible to managers.
- Manila midnight boundary tests include the first instant of a selected day and exclude the first instant of the following day.
- Date presets use the Manila calendar and Monday week start.
- Global search and direct record selection use the shared read contract.
- Existing Realtime broadcasts refresh the shared repository without polling.
- React approval history renders revision state and review timestamps in PHT; the static fallback remains usable if React fails.
- PostgreSQL 17 disposable acceptance, frontend regression tests, React bundle build, migration-manifest verification, and production delivery checks pass.
