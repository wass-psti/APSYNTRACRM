#!/usr/bin/env bash
set -euo pipefail
NAME="${1:?Disposable container required}"
MODE="${2:?install or compare required}"
[[ "$NAME" == cp-tl-gm-policy-* ]] || exit 1
[[ "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$NAME")" == none ]] || exit 1
query() {
 docker exec "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d "$1" -At -c "$2"
}
run_sql() {
 docker exec "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d quotation_release -q -f "/repo/$1"
}
evidence() {
 query "$1" "SELECT jsonb_build_array(
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id)::text,'')) FROM public.tradelink_documents d),
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.review_id)::text,'')) FROM private.tradelink_document_reviews r),
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.document_id,s.revision)::text,'')) FROM private.tradelink_document_revision_snapshots s),
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.document_id,e.revision)::text,'')) FROM private.tradelink_revision_approval_exemptions e),
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.request_id)::text,'')) FROM private.tradelink_review_validations v));"
}
catalog() {
 query "$1" "SELECT jsonb_build_array(
 (SELECT jsonb_agg(jsonb_build_array(n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),pg_get_functiondef(p.oid),p.proacl::text) ORDER BY n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('private','public') AND p.proname LIKE 'tl03_%'),
 (SELECT jsonb_agg(jsonb_build_array(c.relname,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull) ORDER BY c.relname,a.attnum) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid WHERE n.nspname='private' AND c.relname LIKE 'tradelink_%' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped),
 (SELECT jsonb_agg(jsonb_build_array(c.relname,k.conname,pg_get_constraintdef(k.oid)) ORDER BY c.relname,k.conname) FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='private' AND c.relname LIKE 'tradelink_%'),
 (SELECT jsonb_agg(jsonb_build_array(c.relname,t.tgname,pg_get_triggerdef(t.oid)) ORDER BY c.relname,t.tgname) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='private' AND c.relname LIKE 'tradelink_%' AND NOT t.tgisinternal),
 (SELECT jsonb_agg(jsonb_build_array(tablename,indexname,indexdef) ORDER BY tablename,indexname) FROM pg_indexes WHERE schemaname='private' AND tablename LIKE 'tradelink_%'));"
}
case "$MODE" in
 install)
  before="$(evidence quotation_release)"
  run_sql sql/candidates/cp-tl-quotation-approval-01e-atomic.sql
  [[ "$(evidence quotation_release)" == "$before" ]] || { echo "Historical data changed during atomic installation" >&2; exit 1; }
  [[ "$(query quotation_release 'SELECT count(*) FROM private.tradelink_quotation_approver_config')" == 0 ]] || exit 1
  echo "PASS atomic installation preserves existing documents, review evidence, snapshots, exemptions and repeat validations"
  for file in sql/tests/cp-tl-quotation-approval-01c-disposable.sql sql/tests/cp-tl-quotation-approval-01c2-disposable.sql sql/tests/cp-tl-quotation-approval-01d-disposable.sql sql/tests/cp-tl-quotation-approval-01d2-disposable.sql; do
   run_sql "$file"
  done
  [[ "$(evidence quotation_release)" == "$before" ]] || exit 1
  echo "PASS atomic release signed lifecycle, projection, configuration and notifications"
  ;;
 compare)
  [[ "$(catalog quotation_release)" == "$(catalog postgres)" ]] || { echo "Atomic and staged catalog differ" >&2; exit 1; }
  echo "PASS atomic release catalog exactly matches staged qualified functions, grants, columns, constraints, triggers and indexes"
  ;;
 *) exit 1;;
esac
