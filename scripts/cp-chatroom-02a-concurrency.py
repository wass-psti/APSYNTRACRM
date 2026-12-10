"""Independent psql sessions against the disposable mention workflow only."""
import concurrent.futures
import json
import os
import subprocess

assert os.environ.get("PGDATABASE") == "chatroom_mentions_disposable"
W = "00000000-0000-4000-8000-000000000001"
A = "20000000-0000-4000-8000-000000000001"
B = "20000000-0000-4000-8000-000000000002"
KEY = "82000000-0000-4000-8000-000000000003"


def query(sql):
    return subprocess.check_output(
        ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql],
        text=True,
        timeout=30,
    ).strip()


def signed(sql):
    return query(
        f"SELECT set_config('app.test_workspace','{W}',false);"
        f"SELECT set_config('app.test_actor','{A}',false);"
        f"SET ROLE authenticated;{sql}"
    ).splitlines()[-1]


group = signed(
    f"SELECT public.chatroom_create_group_v1('{W}','Concurrent mentions',"
    f"ARRAY['{B}']::uuid[])->>'id';"
)
payload = json.dumps(
    [{"userId": B, "displayName": "Bravo", "start": 0, "length": 6}]
)


def send(_):
    return json.loads(
        signed(
            f"SELECT public.chatroom_send_message_v2('{W}','{group}',"
            f"'{KEY}','@Bravo','{payload}');"
        )
    )


with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(send, range(4)))
assert sum(not result["replayed"] for result in results) == 1
assert len({result["message"]["id"] for result in results}) == 1
assert query(
    f"SELECT count(*)||'|'||max(m.sequence) FROM private.chatroom_messages m "
    f"JOIN private.chatroom_message_mentions r ON r.message_id=m.id "
    f"WHERE m.conversation_id='{group}'"
) == "1|1"
print("CP_CHATROOM_02A_CONCURRENT_RETRY_PASS 4 sessions, 1 message, 1 mention")
