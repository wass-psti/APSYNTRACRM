"""Extract exact production helper definitions for the disposable DDA fixture."""
from pathlib import Path
import sys

root = Path(sys.argv[1]) / "supabase/migrations"
patch = root / "20261211130000_cp_crm_app_access_03b_unified_entry_access.sql"
if "--patch-dda" in sys.argv:
    # Replay the two exact source rewrites from the registered access migration;
    # the original migration also patches unrelated CRM functions.
    text = patch.read_text()
    expected = [
        ("dda.signed_snapshot(uuid)", "  perform dda.require_actor(p_workspace_id);",
         "  perform private.apsyntra_auxiliary_require_access(p_workspace_id,dda.require_actor(p_workspace_id),'daily-department-activity');"),
        ("dda.signed_submit(uuid,uuid,bigint,text,jsonb)", "  return dda.submit(p_workspace_id,v_actor,p_request_id,p_expected_revision,p_action,p_record);",
         "  perform private.apsyntra_auxiliary_require_access(p_workspace_id,v_actor,'daily-department-activity');\n  return dda.submit(p_workspace_id,v_actor,p_request_id,p_expected_revision,p_action,p_record);"),
    ]
    for signature, old, new in expected:
        assert signature in text and old in text
        assert new.replace("'", "''").replace("\n", "\\n") in text, signature
        old_sql = old.replace("'", "''")
        new_sql = new.replace("'", "''")
        print(f"""do $patch$
declare source text:=pg_get_functiondef('{signature}'::regprocedure);
begin
 if length(source)-length(replace(source,'{old_sql}',''))<>length('{old_sql}') then
   raise exception 'Unexpected DDA access patch source';
 end if;
 execute replace(source,'{old_sql}','{new_sql}');
end $patch$;""")
    sys.exit(0)

def extract(filename, start, end):
    source = (root / filename).read_text()
    first = source.index(start)
    last = source.index(end, first) + len(end)
    print(source[first:last])

extract("20261103024034_cp_board_config01_protected_columns_views_v2.sql",
        "CREATE FUNCTION private.wm_board_config_session_active()", "$session$;")
extract("20261110155627_cp_ws01_atomic_signed_workspace_selection_activation.sql",
        "CREATE OR REPLACE FUNCTION public.current_workspace_id(", "END $scope$;")
for signature in [
    "CREATE FUNCTION private.apsyntra_auxiliary_application_keys()",
    "CREATE FUNCTION private.apsyntra_auxiliary_access_enabled(w uuid,u uuid,k text)",
    "CREATE FUNCTION private.apsyntra_auxiliary_require_access(w uuid,u uuid,k text)",
]:
    extract(patch.name, signature, "$fn$;")
print("REVOKE ALL ON FUNCTION private.wm_board_config_session_active() FROM PUBLIC,anon,authenticated;")
print("REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_application_keys(),private.apsyntra_auxiliary_access_enabled(uuid,uuid,text),private.apsyntra_auxiliary_require_access(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;")
