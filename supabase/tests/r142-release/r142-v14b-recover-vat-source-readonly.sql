-- Exact two registered versions only. No schema or ledger modification.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SET LOCAL lock_timeout='3s';
SELECT version,name,cardinality(statements) AS statement_count,statements
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261215104946','20261215105000')
ORDER BY version;
COMMIT;
