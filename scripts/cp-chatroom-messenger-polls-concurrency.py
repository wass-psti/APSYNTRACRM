"""Concurrent poll creation and desired-state voting; disposable PG only."""
import concurrent.futures
import json
import os
import subprocess
import uuid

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

group = signed(A, f"SELECT public.chatroom_create_group_v1('{W}','Concurrent poll',ARRAY['{B}','{C}']::uuid[])->>'id';")
client = str(uuid.uuid4())

def create(_):
    return json.loads(signed(A, f"SELECT public.chatroom_create_poll_v1('{W}','{group}','{client}','Choice?',ARRAY['A','B']);"))

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    created = list(pool.map(create, range(4)))
source = created[0]["message"]["id"]
assert sum(not result["replayed"] for result in created) == 1
assert all(result["message"]["id"] == source for result in created)

def vote(actor):
    return json.loads(signed(actor, f"SELECT public.chatroom_vote_poll_v1('{W}','{group}','{source}',1,NULL);"))

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(vote, [A, B, A, B]))
assert sum(result["changed"] for result in results) == 2
assert all(result["messageId"] == source for result in results)
assert query(f"SELECT count(*) FROM private.chatroom_poll_votes WHERE message_id='{source}'") == "2"
assert query(f"SELECT version FROM private.chatroom_message_polls WHERE message_id='{source}'") == "2"
print("CP_CHATROOM_MESSENGER_POLLS_CONCURRENT_PASS 4 create attempts, one poll; 4 vote attempts, 2 unique mutations")
