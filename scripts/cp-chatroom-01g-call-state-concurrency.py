"""Disposable PostgreSQL only: qualify simultaneous calls to one recipient."""
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

WORKSPACE = "00000000-0000-4000-8000-000000000001"
ALPHA = "20000000-0000-4000-8000-000000000001"
BRAVO = "20000000-0000-4000-8000-000000000002"
THIRD = "20000000-0000-4000-8000-000000000003"

assert os.environ.get("PGDATABASE") == "chatroom_voice_disposable", "Disposable fixture required"


def sql(statement):
    return subprocess.run(
        ["psql", "-X", "-At", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-c", statement],
        capture_output=True, text=True, timeout=20, check=False,
    )


def checked(statement):
    result = sql(statement)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def signed(actor):
    return (
        f"SELECT set_config('app.test_workspace','{WORKSPACE}',false);"
        f"SELECT set_config('app.test_actor','{actor}',false); SET ROLE authenticated;"
    )


# End the single synthetic invitation left by the serial suite, not any live CRM call.
checked("""
UPDATE private.chatroom_calls SET status='cancelled',ended_at=clock_timestamp(),
  end_reason='disposable_fixture_cleanup' WHERE ended_at IS NULL;
""")

pairs = {}
for actor in (ALPHA, THIRD):
    result = checked(signed(actor) + f"SELECT public.chatroom_open_direct_v1('{WORKSPACE}','{BRAVO}')->>'id';")
    pairs[actor] = result.splitlines()[-1]

barrier = Barrier(2)


def initiate(actor):
    barrier.wait(timeout=5)
    return sql(
        "BEGIN;" + signed(actor) +
        f"SELECT public.chatroom_call_start_v1('{WORKSPACE}','{pairs[actor]}',gen_random_uuid(),gen_random_uuid())->'call';"
        "SELECT pg_sleep(1); COMMIT;"
    )


with ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(initiate, (ALPHA, THIRD)))

winners = [r for r in results if r.returncode == 0]
losers = [r for r in results if r.returncode != 0]
assert len(winners) == len(losers) == 1, [(r.returncode, r.stderr) for r in results]
assert "55000" in losers[0].stderr and "Participant already in a call" in losers[0].stderr, losers[0].stderr
call = next(json.loads(line) for line in winners[0].stdout.splitlines() if line.startswith("{"))
assert call["status"] == "ringing" and call["calleeId"] == BRAVO
assert checked("SELECT count(*) FROM private.chatroom_calls WHERE ended_at IS NULL;") == "1"
print("CP_CHATROOM_01G_CONCURRENT_START_PASS one committed invitation one busy response two independent sessions")
