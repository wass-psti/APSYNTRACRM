#!/usr/bin/env bash
set -euo pipefail
# This runner accepts only the already-created, isolated QA container.
NAME="${1:?Disposable container required}"
[[ "$NAME" == cp-tl-gm-policy-* ]] || { echo "Unexpected disposable container name" >&2; exit 1; }
[[ "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$NAME")" == none ]] || { echo "Expected network-isolated QA container" >&2; exit 1; }
psql_fixture() {
 docker exec -i "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"
}
psql_fixture -q -f /repo/sql/tests/cp-tl-quotation-concurrency-setup.sql
actors=(eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee ffffffff-ffff-4fff-8fff-ffffffffffff 12121212-1212-4212-8212-121212121212 aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa)
stages=(sales-head rd-head ifab-head gm)
pids=()
launch() {
 local label="$1" doc="$2" actor="$3" action="$4" expected="$5" hold="$6"
 local sid request
 printf -v sid '5c100002-0000-4000-8000-%012d' "$((actor+1))"
 printf -v request '5c100003-0000-4000-8000-%012d' "$((doc*10+actor+1))"
 printf -v doc '5c100001-0000-4000-8000-%012d' "$doc"
 docker exec -e "PGAPPNAME=cp01c-$label" "$NAME" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -v "actor=${actors[$actor]}" -v "sid=$sid" -v "doc=$doc" -v "stage=${stages[$actor]}" -v "action=$action" \
  -v "request=$request" -v "expected=$expected" -v "hold=$hold" -f /repo/sql/tests/cp-tl-quotation-concurrency-command.sql &
 pids+=("$!")
}
await_event() {
 local label="$1" predicate="$2" found
 for _ in $(seq 1 100); do
  found="$(psql_fixture -At -c "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='cp01c-$label' AND $predicate)")"
  [[ "$found" == t ]] && return 0
  sleep 0.05
 done
 echo "Expected concurrent session wait was not observed: $label" >&2
 return 1
}
finish() {
 local pid
 for pid in "${pids[@]}"; do wait "$pid"; done
 pids=()
}
launch parallel-first 1 0 approve ok 3
await_event parallel-first "wait_event='PgSleep'"
launch parallel-replay 1 0 approve replay 0
launch parallel-rd 1 1 approve ok 0
launch parallel-ifab 1 2 approve ok 0
launch parallel-gm 1 3 approve ok 0
await_event parallel-replay "wait_event_type='Lock'"
finish
launch approval-first 2 3 approve ok 3
await_event approval-first "wait_event='PgSleep'"
launch reject-loses 2 0 reject conflict 0
await_event reject-loses "wait_event_type='Lock'"
finish
launch rejection-first 3 0 reject ok 3
await_event rejection-first "wait_event='PgSleep'"
launch approve-loses 3 3 approve conflict 0
await_event approve-loses "wait_event_type='Lock'"
finish
launch revision-first 4 1 request-revision ok 3
await_event revision-first "wait_event='PgSleep'"
launch conflicting-reject 4 2 reject conflict 0
await_event conflicting-reject "wait_event_type='Lock'"
finish
psql_fixture -q -f /repo/sql/tests/cp-tl-quotation-concurrency-verify.sql
