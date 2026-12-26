"""Concurrent identical forward requests against disposable PostgreSQL."""
import concurrent.futures
import json
import os
import subprocess
assert os.environ.get("PGDATABASE") == "chatroom_mentions_disposable"
W="00000000-0000-4000-8000-000000000001"
A="20000000-0000-4000-8000-000000000001"
B="20000000-0000-4000-8000-000000000002"
C="20000000-0000-4000-8000-000000000003"
KEY="86000000-0000-4000-8000-000000000009"
def query(sql):
    return subprocess.check_output(["psql","-X","-qAt","-v","ON_ERROR_STOP=1","-c",sql],text=True,timeout=30).strip()
def signed(sql):
    return query(f"SELECT set_config('app.test_workspace','{W}',false);SELECT set_config('app.test_actor','{A}',false);SET ROLE authenticated;{sql}").splitlines()[-1]
src=signed(f"SELECT public.chatroom_open_direct_v1('{W}','{B}')->>'id';")
dst=signed(f"SELECT public.chatroom_open_direct_v1('{W}','{C}')->>'id';")
mid=signed(f"SELECT public.chatroom_send_message_v1('{W}','{src}',gen_random_uuid(),'Concurrent forward')->'message'->>'id';")
def forward(_):
    return json.loads(signed(f"SELECT public.chatroom_forward_message_v1('{W}','{src}','{mid}',0,'{dst}','{KEY}');"))
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results=list(pool.map(forward,range(4)))
assert sum(not x["replayed"] for x in results)==1
assert len({x["message"]["id"] for x in results})==1
assert all(x["message"]["forwarded"] for x in results)
assert query(f"SELECT count(*) FROM private.chatroom_messages WHERE conversation_id='{dst}' AND client_message_id='{KEY}'")=="1"
print("CP_CHATROOM_MESSENGER_FORWARDING_CONCURRENT_PASS 4 sessions, 1 unique message")
