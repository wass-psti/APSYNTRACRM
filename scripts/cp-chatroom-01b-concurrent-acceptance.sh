#!/usr/bin/env bash
# Isolated regression: keep two concurrent writes waiting on the same thread lock.
set -euo pipefail
: "${PGDATABASE:?Disposable database required}"
test "$PGDATABASE" = chatroom_01b_disposable
test "${PGHOST:-}" = 127.0.0.1
export PGOPTIONS='-c statement_timeout=30000'

query() { psql -X -Atq -v ON_ERROR_STOP=1 -c "$1"; }
wid=00000000-0000-4000-8000-000000000001
alpha=20000000-0000-4000-8000-000000000001
bravo=20000000-0000-4000-8000-000000000002
retry=30000000-0000-4000-8000-000000000011
other=30000000-0000-4000-8000-000000000012
cid="$(query "SELECT id FROM private.chatroom_conversations WHERE workspace_id='$wid' AND kind='direct'")"
[[ "$cid" =~ ^[a-f0-9-]{36}$ ]]
test "$(query "SELECT count(*) FROM private.chatroom_messages WHERE conversation_id='$cid'")" = 2

send() {
  local label="$1" actor="$2" key="$3" body="$4" hold="$5"
  PGAPPNAME="$label" psql -X -Atq -v ON_ERROR_STOP=1 \
    -v wid="$wid" -v cid="$cid" -v actor="$actor" -v key="$key" -v body="$body" -v hold="$hold" <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.test_workspace', :'wid', true);
SELECT set_config('app.test_actor', :'actor', true);
SELECT public.chatroom_send_message_v1(:'wid', :'cid', :'key', :'body')->'message'->>'id';
SELECT pg_sleep(:'hold'::double precision);
COMMIT;
SQL
}

# A real row-lock wait is required, not merely launching parallel processes.
send chatroom-race-first "$alpha" "$retry" 'Concurrent retry' 12 &
first=$!
trap 'wait || true' EXIT
ready=0
for ((i=0; i<50; i++)); do
  if [[ "$(query "SELECT count(*) FROM pg_stat_activity WHERE application_name='chatroom-race-first' AND wait_event='PgSleep'")" == 1 ]]; then
    ready=1
    break
  fi
  sleep 0.1
done
test "$ready" = 1
send chatroom-race-retry "$alpha" "$retry" 'Concurrent retry' 0 &
second=$!
send chatroom-race-peer "$bravo" "$other" 'Concurrent peer' 0 &
third=$!
waiting=0
for ((i=0; i<50; i++)); do
  if [[ "$(query "SELECT count(*) FROM pg_stat_activity WHERE application_name IN ('chatroom-race-retry','chatroom-race-peer') AND wait_event_type='Lock'")" == 2 ]]; then
    waiting=1
    break
  fi
  sleep 0.1
done
test "$waiting" = 1
wait "$first"
wait "$second"
wait "$third"

# Three submissions must create two rows, with consecutive distinct sequences.
query "SELECT public.chatroom_test_assert((SELECT count(*)=4 AND count(DISTINCT sequence)=4 AND array_agg(sequence ORDER BY sequence)=ARRAY[1,2,3,4]::bigint[] FROM private.chatroom_messages WHERE conversation_id='$cid'),'concurrent sends allocate consecutive unique sequences')"
query "SELECT public.chatroom_test_assert((SELECT count(*)=1 FROM private.chatroom_messages WHERE conversation_id='$cid' AND sender_id='$alpha' AND client_message_id='$retry'),'concurrent retry persists exactly once')"
query "SELECT public.chatroom_test_assert((SELECT count(*)=1 FROM private.chatroom_messages WHERE conversation_id='$cid' AND sender_id='$bravo' AND client_message_id='$other'),'concurrent peer persists exactly once')"
query "SELECT public.chatroom_test_assert((SELECT last_sequence=4 FROM private.chatroom_conversations WHERE id='$cid'),'thread sequence matches persisted messages')"
echo 'CP_CHATROOM_01B_CONCURRENT_MESSAGING_PASS three_submissions=3 new_messages=2 duplicate_rows=0 conflicting_sequences=0 observed_lock_waits=2'
