#!/usr/bin/env bash
# Real PostgreSQL locks in isolated CI; never point this script at production.
set -euo pipefail
test "${PGDATABASE:-}" = chatroom_01c_disposable
test "${PGHOST:-}" = 127.0.0.1
export PGOPTIONS='-c statement_timeout=30000'
query() { psql -X -Atq -v ON_ERROR_STOP=1 -c "$1"; }
wid=00000000-0000-4000-8000-000000000001
alpha=20000000-0000-4000-8000-000000000001
third=20000000-0000-4000-8000-000000000003
gid="$(query "SELECT id FROM private.chatroom_conversations WHERE workspace_id='$wid' AND kind='group' AND title='Project group'")"
[[ "$gid" =~ ^[a-f0-9-]{36}$ ]]
mid="$(query "SELECT id FROM private.chatroom_messages WHERE conversation_id='$gid' AND sequence=1")"
[[ "$mid" =~ ^[a-f0-9-]{36}$ ]]
tmp="$(mktemp -d)"
trap 'wait || true' EXIT
wait_event() {
  local app="$1" event="$2"
  for ((i=0;i<60;i++)); do
    if [[ "$(query "SELECT count(*) FROM pg_stat_activity WHERE application_name='$app' AND $event")" = 1 ]]; then return 0; fi
    sleep 0.1
  done
  return 1
}
# Same expected revision: edit wins; stale delete waits, then fails.
PGAPPNAME=chatroom-management-edit psql -X -Atq -v ON_ERROR_STOP=1 -v wid="$wid" -v gid="$gid" -v mid="$mid" -v actor="$alpha" >"$tmp/edit.log" <<'SQL' &
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.test_workspace',:'wid',true);
SELECT set_config('app.test_actor',:'actor',true);
SELECT public.chatroom_edit_message_v1(:'wid',:'gid',:'mid',0,'Concurrent edit winner');
SELECT pg_sleep(8);
COMMIT;
SQL
first=$!
wait_event chatroom-management-edit "wait_event='PgSleep'"
PGAPPNAME=chatroom-management-delete psql -X -Atq -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -v wid="$wid" -v gid="$gid" -v mid="$mid" -v actor="$alpha" >"$tmp/delete.log" 2>&1 <<'SQL' &
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.test_workspace',:'wid',true);
SELECT set_config('app.test_actor',:'actor',true);
SELECT public.chatroom_delete_message_v1(:'wid',:'gid',:'mid',0);
COMMIT;
SQL
second=$!
wait_event chatroom-management-delete "wait_event_type='Lock'"
wait "$first"
if wait "$second"; then echo "Stale deletion unexpectedly succeeded"; exit 1; fi
grep -q PT409 "$tmp/delete.log"
query "SELECT public.chatroom_test_assert((SELECT revision=1 AND edited_body='Concurrent edit winner' AND deleted_at IS NULL FROM private.chatroom_messages WHERE id='$mid'),'edit/delete serialization')"

# Removal wins the same conversation lock; the removed sender may not submit a new message.
before="$(query "SELECT last_sequence FROM private.chatroom_conversations WHERE id='$gid'")"
PGAPPNAME=chatroom-management-remove psql -X -Atq -v ON_ERROR_STOP=1 -v wid="$wid" -v gid="$gid" -v actor="$alpha" -v third="$third" >"$tmp/remove.log" <<'SQL' &
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.test_workspace',:'wid',true);
SELECT set_config('app.test_actor',:'actor',true);
SELECT public.chatroom_change_group_member_v1(:'wid',:'gid',:'third',false);
SELECT pg_sleep(8);
COMMIT;
SQL
first=$!
wait_event chatroom-management-remove "wait_event='PgSleep'"
PGAPPNAME=chatroom-management-send psql -X -Atq -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -v wid="$wid" -v gid="$gid" -v actor="$third" >"$tmp/send.log" 2>&1 <<'SQL' &
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.test_workspace',:'wid',true);
SELECT set_config('app.test_actor',:'actor',true);
SELECT public.chatroom_send_message_v1(:'wid',:'gid','30000000-0000-4000-8000-000000000099','Removed concurrent sender');
COMMIT;
SQL
second=$!
wait_event chatroom-management-send "wait_event_type='Lock'"
wait "$first"
if wait "$second"; then echo "Removed participant sent a message"; exit 1; fi
grep -q 42501 "$tmp/send.log"
test "$(query "SELECT last_sequence FROM private.chatroom_conversations WHERE id='$gid'")" = "$before"
query "SELECT public.chatroom_test_assert(NOT EXISTS(SELECT 1 FROM private.chatroom_messages WHERE conversation_id='$gid' AND client_message_id='30000000-0000-4000-8000-000000000099'),'no removed sender write')"
echo 'CP_CHATROOM_01C_CONCURRENCY_PASS edit_wins=1 stale_delete_rejected=1 removal_wins=1 removed_send_rejected=1 lock_waits=2'
