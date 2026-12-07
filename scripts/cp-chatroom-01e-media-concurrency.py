#!/usr/bin/env python3
"""Two-session PostgreSQL regression of Storage's rolled-back deletion permission probe.
Requires the disposable Chatroom SQL fixture; never uses production or actual Storage HTTP.
"""
import json
import os
import subprocess
import time
import uuid

DATABASE = "chatroom_01e_disposable"
assert os.environ.get("PGDATABASE") == DATABASE
container = os.environ.get("CP_CHATROOM_PSQL_CONTAINER")
if container:
    assert container.startswith("cp-chatroom-media-race-")
    prefix = ["docker", "exec", "-i", container]
else:
    assert os.environ.get("PGHOST") == "127.0.0.1"
    prefix = []
cmd = prefix + ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, "-U", "postgres"]
workspace = "00000000-0000-4000-8000-000000000001"
actor = "20000000-0000-4000-8000-000000000001"
peer = "20000000-0000-4000-8000-000000000002"
third = "20000000-0000-4000-8000-000000000003"
context = (
    f"SELECT set_config('app.test_workspace','{workspace}',false);"
    f"SELECT set_config('app.test_actor','{actor}',false);"
)

def run(sql):
    result = subprocess.run(cmd, input=sql, text=True, capture_output=True, timeout=15)
    if result.returncode:
        raise RuntimeError(result.stderr[-1500:])
    return result.stdout.strip()

assert run("SELECT current_database();") == DATABASE
assert run("SELECT to_regprocedure('public.chatroom_test_assert(boolean,text)') IS NOT NULL;") == "t"

def fixture():
    group = run(context + f" SET ROLE authenticated; SELECT public.chatroom_create_group_v1('{workspace}','Media race fixture',ARRAY['{peer}','{third}']::uuid[])->>'id';").splitlines()[-1]
    client = str(uuid.uuid4())
    path = f"{workspace}/{group}/{actor}/{client}"
    run(f"INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('chatroom-media','{path}','{actor}','{{\"size\":12,\"mimetype\":\"text/plain\"}}');")
    send = f"SELECT public.chatroom_send_media_v1('{workspace}','{group}','{client}','','file','race.txt','text/plain',12);"
    return group, path, send

def session():
    return subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)

def write(p, text):
    p.stdin.write(text + "\n")
    p.stdin.flush()

def marker(p, label):
    write(p, "\\echo " + label)
    lines = []
    for line in p.stdout:
        lines.append(line.strip())
        if line.strip() == label:
            return lines
    raise RuntimeError("Missing marker " + label)

def finish(p):
    try:
        write(p, "\\q")
    except BrokenPipeError:
        pass
    out, err = p.communicate(timeout=15)
    return p.returncode, out, err

def wait_locked(application):
    for _ in range(50):
        if run(f"SELECT count(*) FROM pg_stat_activity WHERE application_name='{application}' AND wait_event_type='Lock';") == "1":
            return
        time.sleep(.1)
    raise AssertionError(application + " did not wait on the expected object lock")

def records(path):
    return run(f"SELECT (SELECT count(*) FROM private.chatroom_message_media WHERE object_path='{path}')||'|'||(SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media' AND name='{path}');")

processes = []
try:
    group, path, send = fixture()
    deletion = session()
    processes.append(deletion)
    # Storage takes the object row lock, probes RLS in a savepoint, then
    # rolls back the probe before its privileged physical delete.
    write(deletion, context + f" BEGIN; SELECT id FROM storage.objects WHERE name='{path}' FOR UPDATE; SAVEPOINT permission_probe; SET LOCAL ROLE authenticated; SELECT set_config('app.storage_operation','object.delete',true); DELETE FROM storage.objects WHERE name='{path}' RETURNING name; ROLLBACK TO permission_probe;")
    assert path in marker(deletion, "DELETE_PROBE_COMPLETE")
    sending = session()
    processes.append(sending)
    write(sending, context + " SET application_name='chatroom_media_race_send'; SET ROLE authenticated; " + send)
    wait_locked("chatroom_media_race_send")
    write(deletion, f"DELETE FROM storage.objects WHERE name='{path}'; COMMIT;")
    assert finish(deletion)[0] == 0
    code, out, err = finish(sending)
    assert code != 0 and "Verified media upload required" in err, (code, out, err)
    assert records(path) == "0|0"
    assert run(f"SELECT last_sequence FROM private.chatroom_conversations WHERE id='{group}';") == "0"
    print("PASS discard wins: no committed media, no sequence allocation")

    group, path, send = fixture()
    sending = session()
    processes.append(sending)
    write(sending, context + " BEGIN; SET LOCAL ROLE authenticated; " + send)
    lines = marker(sending, "SEND_COMPLETE")
    assert any('"media"' in line and path in line for line in lines)
    deletion = session()
    processes.append(deletion)
    write(deletion, context + f" SET application_name='chatroom_media_race_delete'; BEGIN; SELECT id FROM storage.objects WHERE name='{path}' FOR UPDATE; SAVEPOINT permission_probe; SET LOCAL ROLE authenticated; SELECT set_config('app.storage_operation','object.delete',true); WITH removed AS (DELETE FROM storage.objects WHERE name='{path}' RETURNING name) SELECT 'deleted='||count(*) FROM removed; ROLLBACK TO permission_probe; COMMIT;")
    wait_locked("chatroom_media_race_delete")
    write(sending, "COMMIT;")
    assert finish(sending)[0] == 0
    code, out, err = finish(deletion)
    assert code == 0 and "deleted=0" in out, (code, out, err)
    assert records(path) == "1|1"
    assert run(f"SELECT last_sequence FROM private.chatroom_conversations WHERE id='{group}';") == "1"
    print("PASS send wins: committed object cannot be discarded")
    print("CP_CHATROOM_01E_MEDIA_CONCURRENCY_PASS")
finally:
    for process in processes:
        if process.poll() is None:
            process.kill()
            process.communicate(timeout=5)
