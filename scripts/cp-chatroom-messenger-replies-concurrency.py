"""Concurrent signed-role reply retries in the existing disposable fixture."""
import concurrent.futures
import json
import os
import subprocess

assert os.environ.get("PGDATABASE") == "chatroom_mentions_disposable"
W = "00000000-0000-4000-8000-000000000001"
A = "20000000-0000-4000-8000-000000000001"
B = "20000000-0000-4000-8000-000000000002"
C = "20000000-0000-4000-8000-000000000003"
KEY = "85000000-0000-4000-8000-000000000001"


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
    f"SELECT public.chatroom_create_group_v1('{W}','Concurrent replies',"
    f"ARRAY['{B}','{C}']::uuid[])->>'id';"
)
source = signed(
    f"SELECT public.chatroom_send_message_v1('{W}','{group}',gen_random_uuid(),"
    "'Concurrent source')->'message'->>'id';"
)


def reply(_):
    return json.loads(
        signed(
            f"SELECT public.chatroom_send_message_v3('{W}','{group}','{KEY}',"
            f"'Concurrent reply','[]','{source}');"
        )
    )


with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(reply, range(4)))
assert sum(not result["replayed"] for result in results) == 1
assert len({result["message"]["id"] for result in results}) == 1
assert all(result["replyToMessageId"] == source for result in results)
assert query(
    f"SELECT count(*)||'|'||max(sequence)||'|'||count(reply_to_message_id) "
    f"FROM private.chatroom_messages WHERE conversation_id='{group}'"
) == "2|2|1"
print("CP_CHATROOM_MESSENGER_REPLIES_CONCURRENT_PASS 4 sessions, 1 new message, 1 source relation")
