# CP-FRT-REFERENCE-02J — Selected request editor

Reuse the existing three-step New Fund Request wizard with Edit Fund Request and Save Changes. The signed snapshot supplies the real request date, filing state and stable expense IDs. Company, request date, voucher and requestor identity are preserved. Destination account is never returned; a blank input retains it. New-request draft storage and the creation RPC are not used.

The candidate SQL is unactivated. Qualify exact source using the existing disposable PostgreSQL acceptance script. Existing finance roles and existing pre-approval financial correction lifecycle are retained; date correction remains available after financial review through the established CAS. No direct table grants or roles change. Activation of these two signed functions requires explicit production authorization after qualification.

Do not merge/deploy the editor ahead of verified activation; no duplicate QA request, finance approval, GM transfer or bank execution.
