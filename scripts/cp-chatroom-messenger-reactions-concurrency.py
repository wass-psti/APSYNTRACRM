"""Concurrent desired-state reaction retries against disposable PG only."""
import concurrent.futures
import json
import os
import subprocess

assert os.environ.get("PGDATABASE") == "chatroom_mentions_disposable"
W = "00000000-0000-4000-8000-000000000001"
A = "20000000-0000-4000-8000-000000000001"
B = "20000000-0000-4000-8000-000000000002"
C = "20000000-0000-4000-8000-000000000003"

def query(sql):
    return subprocess.check_output(
        ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql],
        text=True, timeout=30,
    ).strip()

def signed(actor, sql):
    return query(f"SELECT set_config('app.test_workspace','{W}',false);"
                 f"SELECT set_config('app.test_actor','{actor}',false);"
                 f"SET ROLE authenticated;{sql}").splitlines()[-1]

group = signed(A, f"SELECT public.chatroom_create_group_v1('{W}','Concurrent reactions',ARRAY['{B}','{C}']::uuid[])->>'id';")
source = signed(A, f"SELECT public.chatroom_send_message_v1('{W}','{group}',gen_random_uuid(),'Concurrent reaction source')->'message'->>'id';")

def react(actor):
    return json.loads(signed(actor, f"SELECT public.chatroom_set_reaction_v1('{W}','{group}','{source}','love',NULL);"))

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(react, [A, B, A, B]))
assert sum(result["changed"] for result in results) == 2
assert all(result["messageId"] == source for result in results)
assert query(f"SELECT count(*) FROM private.chatroom_message_reactions WHERE message_id='{source}'") == "2"
assert query(f"SELECT reaction_version FROM private.chatroom_messages WHERE id='{source}'") == "2"
print("CP_CHATROOM_MESSENGER_REACTIONS_CONCURRENT_PASS 4 sessions, 2 unique mutations")
