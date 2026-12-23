// Read-only native contract probe. Run against a nonproduction database or
// production for catalog inspection only. No document writes.
BEGIN READ ONLY;
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
       md5(pg_get_functiondef(p.oid)) AS definition_hash
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='private'
AND p.proname IN ('tl03_validate_draft','tl03_save','tl03_create_document')
ORDER BY p.proname;
SELECT private.tl03_validate_draft(
 '{"documentType":"quotation","documentNumber":"Q-999999","items":[{"id":"synthetic-1","kind":"item","description":"Synthetic contract probe","quantity":2,"unitPrice":50}]}'::jsonb
) AS validated_payload;
ROLLBACK;
