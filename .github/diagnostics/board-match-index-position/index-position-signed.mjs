// Diagnostic only: independent native matching-index and position gate, no attachment receipt candidate.
// This uses reviewed, hash-pinned proposed forward replay. Never skip failed
// migration preconditions; full source replay remains UNVERIFIED until CI.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {longText,phase,positionPhase,benchmark,verifyMatchModes,buildWithSignedWriter} from './match-index/index-acceptance.mjs';
assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable CI required');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const local=v=>{const url=new URL(v);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));return url;};
const api=local(status.API_URL).origin;
const dbUrl=local(status.DB_URL).toString();
const {Client}=createRequire(resolve(process.env.BOARD_IMPORT_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl}), contend=new Client({connectionString:dbUrl});
assert.equal(local(status.DB_URL).port,'55432','Stage-G disposable PostgreSQL port required');
assert.equal(local(status.API_URL).port,'54321','Stage-G disposable API port required');
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const sql=(text,values=[])=>db.query(text,values);
const first=async(text,values=[])=> (await sql(text,values)).rows[0];
const {WORK_MANAGEMENT_WORKSPACE_ID:ws}=await import(resolve('frontend/workspace-identity.js'));
assert.match(ws,/^[a-f0-9-]{36}$/);
async function request(path,{token=anon,key=anon,method,body,raw=false,headers={}}={}){
 const response=await fetch(api+path,{signal:AbortSignal.timeout(12000),redirect:'error',method:method||(body===undefined?'GET':'POST'),
  headers:{apikey:key,authorization:'Bearer '+token,...(body===undefined?{}:{'content-type':'application/json'}),...headers},
  body:Buffer.isBuffer(body)?body:body===undefined?undefined:JSON.stringify(body)});
 const data=raw?Buffer.from(await response.arrayBuffer()):await response.json().catch(()=>null);
 return {status:response.status,body:data};
}
const rpc=(actor,name,body={})=>request('/rest/v1/rpc/'+name,{token:actor?.token||anon,body});
const expect=(r,codes=200)=>{assert.ok([codes].flat().includes(r.status),JSON.stringify({status:r.status,code:r.body?.code,message:r.body?.message}));return r.body;};
async function actor(label,{member=true,role=null}={}){
 const email='import-attachments-'+label+'-'+randomUUID()+'@example.invalid',password=randomBytes(25).toString('base64url');
 const {id}=expect(await request('/auth/v1/admin/users',{token:service,key:service,body:{email,password,email_confirm:true}}),[200,201]);
 await sql("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set status='active',platform_role='employee'",[id,email,label]);
 if(member)await sql('insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true',[ws,id]);
 else await sql('update public.workspace_members set active=false where workspace_id=$1 and user_id=$2',[ws,id]);
 if(role)await sql('insert into public.apsyntra_crm_platform_roles(workspace_id,user_id,role,assigned_by) values($1,$2,$3,$2)',[ws,id,role]);
 const signed=expect(await request('/auth/v1/token?grant_type=password',{body:{email,password}}));
 const person={id,token:signed.access_token};
 assert.equal(expect(await request('/auth/v1/user',{token:person.token})).id,id);
 if(member){
  const before=expect(await rpc(person,'wm_auth_access_context'));
  if(before.workspace_id!==ws)expect(await rpc(person,'wm_ws01_select',{p_workspace_id:ws,p_expected_workspace_id:before.workspace_id}));
  const after=expect(await rpc(person,'wm_auth_access_context'));assert.equal(after.workspace_id,ws);assert.equal(after.user_id,id);
 }
 return person;
}
const provenance={
 // Literal body MD5 from exact registered sources, confirmed during PG replay.
 'private.wm_status_assert_visible_v1':'dbd8e844a118c9afd5445060a119a1a9',
 'private.wm_column_assert_edit_v1':'76994b31df4ab4cb3a82fb734e6b496b',
 'private.wm_column_access_target_v1':'92737cd241bec75f6f8077afe51f8b43',
 'private.wm_status_policy_lock_v1':'d6a1c2a16c15dc2164ebfaefd78f0507',
 'public.wm_board_lifecycle_v2':'b35303ce33fef28abe754f645e7a8880',
 'private.wm_board_config_session_active':'a56f98bfe3c2ac0e74f76eb3f504323f',
 'private.wm_r142_ordinary_board_v1':'9fce951b55ceb684e2b67abb47ad86d8',
 'private.wm_status_assert_copy_safe_v1':'f893d7cd790522a5516bde5274854fe1',
 'private.ws01_signed_actor_session':'c9e969c34bc95d13e3cf4d5831958e3e',
 'public.current_workspace_id':'09728696993bcbafa966acf39fcc69e3',
 'public.wm_r143c_storage_writable_v1':'5640e1d8fce6943ef40589f715f4b002',
 'public.wm_set_board_cell':'3e5de0f2f70ed485269574b059ef3470',
 'public.wm_set_board_cell_if_current':'86e57756ee28e512f6405b07182f5eda',
 'public.wm_spreadsheet_board_batch_once':'b2942a873de5b721ed92dd4fd529df2b',
 'public.wm_spreadsheet_board_create_once':'89009eed97c27fe619e21486e74b2fb0',
 'public.wm_spreadsheet_board_progress':'f8a0139b789c559a96eaf865a43ecf9e',
 'public.wm_import_board_wizard_atomic':'bf41271e7874c5e0e4b4e3d5366c45ee',
 'public.wm_import_board_wizard_extended_atomic':'4257a3738814ea5dd824dde13765224d',
 'public.work_board_access':'6edb94843c3019cc9dda22da7f35dab0',
 'public.work_board_normalize_column_shape':'b6f726433cdfacd00f76ca86ea8e0570',
 'public.work_board_validate_column_type':'3024971c9dbea2787a5afe4a4633650f',
 'public.work_board_validate_column_value':'c4067cfbcc99693b3a0f79b9372c40b1',
 'wm_internal.work_board_item_belongs_to_board':'255f5177e34496952a0b82f9670b0d00'
};
const policies={
 'wm board files delete':'1fbaa156d2a26fd5129796dd4ef2b0c0',
 'wm board files insert':'5f62bec1272d29dcac0f023f2f3cc772',
 'wm board files read':'3e2c35ed6734c26caac1f17f7e47b3ce',
 'wm_board_schedule_media_delete':'887e530528b3c1b7b61ae59cc3030f99',
 'wm_board_schedule_media_read':'5013d1115de2662ebf68a572d1ba62e3',
 'wm_board_schedule_media_update':'cc6bccc97ca6eb78af398e5273b6e497',
 'wm_r143c_storage_delete_guard':'02126715a92d458665e466a4b31e4ff4',
 'wm_r143c_storage_insert_guard':'207ff85515eca45141bcf3d65522c15f',
 'wm_r143c_storage_update_guard':'8253215ba991f7526424c8c5b8bdb4d1'
};

// Scoped Board/Storage replay: Directory02 is deliberately outside this dependency
// set; its OT/Teams role UI is not required by the ordinary Board/Storage path.
// The installed live catalog below is independently observed metadata only.
const boardStorageDependencies=[
  {
    "identity": "private.wm_board_column_recovery_safe_v1",
    "args": "p_old work_board_columns, p_new work_board_columns",
    "body": "be6ef8a1332448e279b89b5ccb579c0a",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_board_connect_sides_v1",
    "args": "p_board uuid",
    "body": "10ec42302eb3b03d8b550fde822ca717",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_board_doc_cell_v1",
    "args": "",
    "body": "497099f4e1ffebee5da991a3fb8a5dcd",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_board_is_protected",
    "args": "p_board_id uuid",
    "body": "bc4f112cc3dc2afc398743c48bdd315e",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_board_shared_rules_v1",
    "args": "p_board uuid",
    "body": "db302830df85af3ab098df8fe0f573a6",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_board_typed_cell_v1",
    "args": "p_board uuid, p_item uuid, p_column uuid, p_type text, p_permission text",
    "body": "42733f5fecbda60518ddf3f9c8b6a582",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_column_access_target_v1",
    "args": "p_board uuid, p_column uuid",
    "body": "92737cd241bec75f6f8077afe51f8b43",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_column_assert_edit_v1",
    "args": "p_column uuid",
    "body": "76994b31df4ab4cb3a82fb734e6b496b",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_column_can_edit_v1",
    "args": "p_column uuid",
    "body": "cb5a06c6295bde55b948cf3a39eccbfd",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_is_workspace_board_admin",
    "args": "p_user uuid, p_workspace uuid",
    "body": "c2f026528a50db22c8498eb01e1fcf4e",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_r143c_hidden_v1",
    "args": "p_group uuid",
    "body": "4e18773c1b278439280ed76474904823",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_status_can_view_v1",
    "args": "p_column uuid",
    "body": "80c96132cdca849316f7be6327e462f4",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_status_policy_ordinary_v1",
    "args": "p_board uuid",
    "body": "7d94c496ee8136a1709dd20115f97ccf",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_status_view_eligible_v1",
    "args": "p_board uuid",
    "body": "e2c9b571753920afc9b610d0fe2175ad",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.wm_status_view_schema_guard_v1",
    "args": "",
    "body": "0d36a2403752d61fe49627767eddaebc",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "private.ws01_signed_actor_session",
    "args": "",
    "body": "c9e969c34bc95d13e3cf4d5831958e3e",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.apsyntra_crm_effective_role",
    "args": "p_user uuid, p_workspace uuid",
    "body": "137b9f377d7d7d93822d3608b008bdb9",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.apsyntra_crm_explicit_role",
    "args": "p_user uuid, p_workspace uuid",
    "body": "236101c16663979ed8e0ff95348a97a7",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.current_workspace_id",
    "args": "p_user_id uuid",
    "body": "09728696993bcbafa966acf39fcc69e3",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.is_platform_admin",
    "args": "check_user uuid",
    "body": "d73658185d11d7e31fec4dd51d4ddfeb",
    "prosecdef": true,
    "proconfig": [
      "search_path=public"
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_column_access_indicators_v2",
    "args": "p_board_id uuid",
    "body": "9a9b8e4ca57a0b24ef5ae44049c03a7d",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_column_access_read_v1",
    "args": "p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone, p_mode text",
    "body": "58b1570e64cb7631ce010cea7ee14e6d",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_column_access_set_v1",
    "args": "p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone, p_mode text, p_allowed_user_ids uuid[]",
    "body": "b3ffcef5db7aba222cc643ae0aa4ce3a",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_column_duplicate_v1",
    "args": "p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone, p_with_values boolean",
    "body": "760497c885677b3e1277b21eb198b62d",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_connect_boards_v1",
    "args": "p_board_id uuid",
    "body": "137aba042c16bba318cdfbb9a97af740",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_connect_items_v1",
    "args": "p_board_id uuid, p_column_id uuid, p_query text",
    "body": "d13ba9dabd23f95ed4369f410ceb4de0",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_connect_read_v1",
    "args": "p_board_id uuid",
    "body": "36ee5396609ef21d6ad86d4d0857ae9d",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_connect_set_v1",
    "args": "p_board_id uuid, p_item_id uuid, p_column_id uuid, p_item_ids uuid[]",
    "body": "6c36d9f64ef7f173679e79c41d7d8972",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_connect_setup_v1",
    "args": "p_board_id uuid, p_column_id uuid, p_board_ids uuid[]",
    "body": "b3327508cb7c418caabb76f6aad5ddd5",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_doc_read_v1",
    "args": "p_board_id uuid, p_item_id uuid, p_column_id uuid",
    "body": "61b82350d9d5f7d53c32155d17935c85",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_doc_remove_v1",
    "args": "p_board_id uuid, p_item_id uuid, p_column_id uuid, p_doc_id uuid",
    "body": "deba8dd63af4bdaa4dc4735f19e93c1b",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_doc_save_v1",
    "args": "p_board_id uuid, p_item_id uuid, p_column_id uuid, p_doc_id uuid, p_revision integer, p_title text, p_content jsonb, p_images jsonb",
    "body": "d89b7a90ec2b629864936ed00187cf4f",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_schedule_storage_access_v1",
    "args": "p_bucket text, p_name text, p_owner text, p_action text",
    "body": "9a1427d93ee589ff6bb1d65fedca3cec",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_board_schema_mutate",
    "args": "p_board_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_column_id uuid, p_name text, p_data_type text, p_config jsonb, p_visible boolean, p_confirm_delete boolean",
    "body": "29f7a1c8fc6312184256d28c45f41f75",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_create_board_configured",
    "args": "p_name text, p_description text, p_columns jsonb",
    "body": "c48d2103879276db477c1fa0265e8097",
    "prosecdef": true,
    "proconfig": [
      "search_path=public"
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.wm_r143c_storage_writable_v1",
    "args": "p_bucket text, p_name text",
    "body": "5640e1d8fce6943ef40589f715f4b002",
    "prosecdef": true,
    "proconfig": [
      "search_path=\"\""
    ],
    "provolatile": "v",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.work_board_normalize_column_shape",
    "args": "p_type text, p_config jsonb",
    "body": "b6f726433cdfacd00f76ca86ea8e0570",
    "prosecdef": false,
    "proconfig": [
      "search_path=public"
    ],
    "provolatile": "i",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "PUBLIC",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "public.work_board_validate_column_type",
    "args": "p_board_id uuid, p_column_id uuid, p_value jsonb",
    "body": "3024971c9dbea2787a5afe4a4633650f",
    "prosecdef": true,
    "proconfig": [
      "search_path=public"
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "PUBLIC",
        "EXECUTE",
        false
      ]
    ]
  },
  {
    "identity": "wm_internal.work_board_item_belongs_to_board",
    "args": "p_item_id uuid, p_board_id uuid",
    "body": "255f5177e34496952a0b82f9670b0d00",
    "prosecdef": true,
    "proconfig": [
      "search_path=pg_catalog, public"
    ],
    "provolatile": "s",
    "acl": [
      [
        "postgres",
        "authenticated",
        "EXECUTE",
        false
      ],
      [
        "postgres",
        "postgres",
        "EXECUTE",
        false
      ]
    ]
  }
];
const installedStoragePolicyMetadata=[
  {
    "policyname": "wm board files delete",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "DELETE",
    "signature": "1fbaa156d2a26fd5129796dd4ef2b0c0"
  },
  {
    "policyname": "wm board files insert",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "INSERT",
    "signature": "5f62bec1272d29dcac0f023f2f3cc772"
  },
  {
    "policyname": "wm board files read",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "SELECT",
    "signature": "3e2c35ed6734c26caac1f17f7e47b3ce"
  },
  {
    "policyname": "wm_board_schedule_media_delete",
    "permissive": "RESTRICTIVE",
    "roles": "{authenticated}",
    "cmd": "DELETE",
    "signature": "887e530528b3c1b7b61ae59cc3030f99"
  },
  {
    "policyname": "wm_board_schedule_media_read",
    "permissive": "RESTRICTIVE",
    "roles": "{authenticated}",
    "cmd": "SELECT",
    "signature": "5013d1115de2662ebf68a572d1ba62e3"
  },
  {
    "policyname": "wm_board_schedule_media_update",
    "permissive": "RESTRICTIVE",
    "roles": "{authenticated}",
    "cmd": "UPDATE",
    "signature": "cc6bccc97ca6eb78af398e5273b6e497"
  },
  {
    "policyname": "wm_r143c_storage_delete_guard",
    "permissive": "RESTRICTIVE",
    "roles": "{authenticated}",
    "cmd": "DELETE",
    "signature": "02126715a92d458665e466a4b31e4ff4"
  },
  {
    "policyname": "wm_r143c_storage_insert_guard",
    "permissive": "RESTRICTIVE",
    "roles": "{authenticated}",
    "cmd": "INSERT",
    "signature": "207ff85515eca45141bcf3d65522c15f"
  },
  {
    "policyname": "wm_r143c_storage_update_guard",
    "permissive": "RESTRICTIVE",
    "roles": "{authenticated}",
    "cmd": "UPDATE",
    "signature": "8253215ba991f7526424c8c5b8bdb4d1"
  }
];
const type16SourceLf={
  "private.wm_board_connect_sides_v1": "56de7ffac034a384afde14e7b125e7e3",
  "private.wm_board_doc_cell_v1": "2323e760b3dc5f96b1de8ce7dfca6291",
  "private.wm_board_typed_cell_v1": "9239c66ba684aca0173c882c728ae0e2",
  "public.wm_board_connect_boards_v1": "3c80f642b253cf5cd66fab50de3fa31e",
  "public.wm_board_connect_items_v1": "f2b56f54fdbce9821492eb73b01bdf3b",
  "public.wm_board_connect_read_v1": "0ea28fb4c73a1a2503486cad55045765",
  "public.wm_board_connect_set_v1": "43d267bf7c77000984d81e6cc5253778",
  "public.wm_board_connect_setup_v1": "0d9956f97d59a470cfc49b85af9330f5",
  "public.wm_board_doc_read_v1": "40251bdcf9766d5232705e2eb2df5224",
  "public.wm_board_doc_remove_v1": "5bc9cfa2919b3ef66d908227f6b96910",
  "public.wm_board_doc_save_v1": "eb613b438c2d7dd8dc417da9e5e5c4fd"
};
const type16Objects={
  "tables": [
    {
      "acl": [
        "postgres=arwdDxtm/postgres"
      ],
      "rls": true,
      "name": "wm_board_connected_items_v1",
      "columns": [
        [
          "connection_id",
          "uuid",
          true,
          null
        ],
        [
          "item_a",
          "uuid",
          true,
          null
        ],
        [
          "item_b",
          "uuid",
          true,
          null
        ],
        [
          "created_by",
          "uuid",
          true,
          null
        ],
        [
          "created_at",
          "timestamp with time zone",
          true,
          "clock_timestamp()"
        ]
      ],
      "indexes": [
        "CREATE INDEX wm_board_connected_items_b ON private.wm_board_connected_items_v1 USING btree (connection_id, item_b)",
        "CREATE UNIQUE INDEX wm_board_connected_items_v1_pkey ON private.wm_board_connected_items_v1 USING btree (connection_id, item_a, item_b)"
      ],
      "constraints": [
        "FOREIGN KEY (connection_id) REFERENCES private.wm_board_connections_v1(id) ON DELETE CASCADE",
        "PRIMARY KEY (connection_id, item_a, item_b)"
      ]
    },
    {
      "acl": [
        "postgres=arwdDxtm/postgres"
      ],
      "rls": true,
      "name": "wm_board_connections_v1",
      "columns": [
        [
          "id",
          "uuid",
          true,
          "gen_random_uuid()"
        ],
        [
          "board_a",
          "uuid",
          true,
          null
        ],
        [
          "column_a",
          "uuid",
          true,
          null
        ],
        [
          "board_b",
          "uuid",
          true,
          null
        ],
        [
          "column_b",
          "uuid",
          true,
          null
        ],
        [
          "created_by",
          "uuid",
          true,
          null
        ],
        [
          "created_at",
          "timestamp with time zone",
          true,
          "clock_timestamp()"
        ]
      ],
      "indexes": [
        "CREATE INDEX wm_board_connections_a ON private.wm_board_connections_v1 USING btree (board_a)",
        "CREATE INDEX wm_board_connections_b ON private.wm_board_connections_v1 USING btree (board_b)",
        "CREATE UNIQUE INDEX wm_board_connections_v1_column_a_column_b_key ON private.wm_board_connections_v1 USING btree (column_a, column_b)",
        "CREATE UNIQUE INDEX wm_board_connections_v1_pkey ON private.wm_board_connections_v1 USING btree (id)"
      ],
      "constraints": [
        "FOREIGN KEY (board_a) REFERENCES work_boards(id) ON DELETE CASCADE",
        "FOREIGN KEY (board_b) REFERENCES work_boards(id) ON DELETE CASCADE",
        "CHECK ((board_a <> board_b))",
        "UNIQUE (column_a, column_b)",
        "PRIMARY KEY (id)"
      ]
    },
    {
      "acl": [
        "postgres=arwdDxtm/postgres"
      ],
      "rls": true,
      "name": "wm_board_docs_v1",
      "columns": [
        [
          "id",
          "uuid",
          true,
          null
        ],
        [
          "board_id",
          "uuid",
          true,
          null
        ],
        [
          "item_id",
          "uuid",
          true,
          null
        ],
        [
          "column_id",
          "uuid",
          true,
          null
        ],
        [
          "title",
          "text",
          true,
          null
        ],
        [
          "content",
          "jsonb",
          true,
          null
        ],
        [
          "images",
          "jsonb",
          true,
          "'{}'::jsonb"
        ],
        [
          "revision",
          "integer",
          true,
          "1"
        ],
        [
          "created_by",
          "uuid",
          true,
          null
        ],
        [
          "created_at",
          "timestamp with time zone",
          true,
          "clock_timestamp()"
        ],
        [
          "updated_by",
          "uuid",
          true,
          null
        ],
        [
          "updated_at",
          "timestamp with time zone",
          true,
          "clock_timestamp()"
        ]
      ],
      "indexes": [
        "CREATE INDEX wm_board_docs_board ON private.wm_board_docs_v1 USING btree (board_id)",
        "CREATE UNIQUE INDEX wm_board_docs_v1_pkey ON private.wm_board_docs_v1 USING btree (id)"
      ],
      "constraints": [
        "FOREIGN KEY (board_id) REFERENCES work_boards(id) ON DELETE CASCADE",
        "PRIMARY KEY (id)",
        "CHECK (((char_length(title) >= 1) AND (char_length(title) <= 240)))"
      ]
    }
  ],
  "trigger": "CREATE TRIGGER wm_board_doc_cell_v1 BEFORE INSERT OR UPDATE OF value ON public.work_board_item_values FOR EACH ROW WHEN (((jsonb_typeof(new.value) = 'object'::text) AND (new.value ? 'doc'::text))) EXECUTE FUNCTION private.wm_board_doc_cell_v1()",
  "type_constraint": "CHECK ((data_type = ANY (ARRAY['text'::text, 'long_text'::text, 'number'::text, 'status'::text, 'dropdown'::text, 'date'::text, 'people'::text, 'checkbox'::text, 'url'::text, 'email'::text, 'timeline'::text, 'files'::text, 'doc'::text, 'connect'::text, 'formula'::text])))"
};
async function verifyBoardStorageDependencyCatalog(){
 const {rows}=await sql(`select n.nspname||'.'||p.proname identity,pg_get_function_identity_arguments(p.oid) args,md5(p.prosrc) body,
   md5(replace(p.prosrc,E'\\r\\n',E'\\n')) lf,md5(replace(replace(p.prosrc,E'\\r\\n',E'\\n'),E'\\n',E'\\r\\n')) crlf,p.prosecdef,p.proconfig,p.provolatile,
   coalesce((select jsonb_agg(jsonb_build_array(a.grantor::regrole::text,case when a.grantee=0 then 'PUBLIC' else a.grantee::regrole::text end,a.privilege_type,a.is_grantable)
     order by a.grantor::regrole::text,case when a.grantee=0 then 'PUBLIC' else a.grantee::regrole::text end,a.privilege_type,a.is_grantable)
     from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a),'[]'::jsonb) acl
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname||'.'||p.proname=any($1::text[]) order by identity,args`,[boardStorageDependencies.map(d=>d.identity)]);
 // Three prior exact LF bodies and eleven exact Type16 direct additions differ
 // only by known CRLF installation. No general body normalization is accepted.
 for(const row of rows){
  const expected=boardStorageDependencies.find(d=>d.identity===row.identity&&d.args===row.args);
  if(expected&&['private.wm_is_workspace_board_admin','private.wm_board_shared_rules_v1','private.wm_column_access_target_v1'].includes(row.identity)&&row.crlf===expected.body)row.body=row.crlf;
  if(expected&&type16SourceLf[row.identity]&&row.lf===type16SourceLf[row.identity]&&row.crlf===expected.body)row.body=expected.body;
  // The exact schema mutate source after both registered patches has LF MD5 428fa9af49ccf6dfe3cd00a7feb47c0b.
  // Live has mixed line endings; require exact normalized body, not any CRLF body.
  if(expected&&row.identity==='public.wm_board_schema_mutate'&&row.lf==='428fa9af49ccf6dfe3cd00a7feb47c0b')row.body=expected.body;
  delete row.crlf;delete row.lf;
 }
 assert.deepEqual(rows,boardStorageDependencies,'Exact live Board/Storage auth dependency metadata differs');
 const metadata=(await sql(`select policyname,permissive,roles::text,cmd,md5(coalesce(qual,'')||'|'||coalesce(with_check,'')) signature
   from pg_policies where schemaname='storage' and tablename='objects' and policyname=any($1::text[]) order by policyname`,
   [installedStoragePolicyMetadata.map(p=>p.policyname)])).rows;
 assert.deepEqual(metadata,installedStoragePolicyMetadata,'Storage policy grants/mode/body differ');
 const objects=await first(`with tables as(
   select c.oid,c.relname,c.relrowsecurity,c.relacl from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='private' and c.relname in ('wm_board_docs_v1','wm_board_connections_v1','wm_board_connected_items_v1'))
   select jsonb_build_object('tables',(select jsonb_agg(jsonb_build_object('name',relname,'rls',relrowsecurity,'acl',relacl,
   'columns',(select jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid)) order by a.attnum)
   from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=t.oid and a.attnum>0 and not a.attisdropped),
   'constraints',(select jsonb_agg(pg_get_constraintdef(oid) order by conname) from pg_constraint where conrelid=t.oid),
   'indexes',(select jsonb_agg(pg_get_indexdef(indexrelid) order by indexrelid::regclass::text) from pg_index where indrelid=t.oid)) order by relname) from tables t),
   'trigger',(select pg_get_triggerdef(oid) from pg_trigger where tgrelid='public.work_board_item_values'::regclass and tgname='wm_board_doc_cell_v1' and not tgisinternal),
   'type_constraint',(select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.work_board_columns'::regclass and conname='work_board_columns_data_type_check')) metadata`);
 assert.deepEqual(objects.metadata,type16Objects,'Current Type16 object definition or table ACL differs from live');
 console.log('CURRENT_TYPE16_OBJECT_CATALOG_PASS',JSON.stringify({routineCount:19,tables:3,columns:24,constraints:10,indexes:8,trigger:true,types:15}));
 console.log('SCOPED_BOARD_STORAGE_DEPENDENCY_CATALOG_PASS routines='+rows.length+' policies='+metadata.length);
}

// Compare grants, security mode, search path, and complete storage policy/trigger
// identity before and after the candidate. Preserve existing direct ACLs.
const aclSnapshot=async()=>({
 routines:(await sql(`select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' identity,
   p.prosecdef,p.proconfig,coalesce((select jsonb_agg(jsonb_build_array(a.grantor::regrole::text,case when a.grantee=0 then 'PUBLIC' else a.grantee::regrole::text end,a.privilege_type,a.is_grantable) order by a.grantee,a.privilege_type,a.grantor) from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a),'[]'::jsonb) acl
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname||'.'||p.proname=any($1::text[]) order by identity`,[Object.keys(provenance)])).rows,
 storage:(await sql("select policyname,permissive,roles,cmd,qual,with_check from pg_policies where schemaname='storage' and tablename='objects' order by policyname")).rows,
 bucket:(await sql("select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='work-board-files'")).rows,
 triggers:(await sql(`select n.nspname,c.relname,t.tgname,pg_get_triggerdef(t.oid) definition from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and (n.nspname='storage' and c.relname='objects' or n.nspname='public' and c.relname like 'work_board%') order by 1,2,3`)).rows
});
const unchangedBodies=async()=> (await sql(`select n.nspname||'.'||p.proname identity,md5(p.prosrc) body from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname||'.'||p.proname=any($1::text[]) order by identity`,[Object.keys(provenance).filter(name=>!['public.wm_import_board_wizard_atomic','public.wm_import_board_wizard_extended_atomic'].includes(name))])).rows;
const dbDeadlocks=async()=>Number((await first("select deadlocks::text from pg_stat_database where datname=current_database()")).deadlocks);
const dbRollbacks=async()=>{await sql('select pg_stat_clear_snapshot()');return Number((await first("select xact_rollback::text from pg_stat_database where datname=current_database()")).xact_rollback);};
const dir=process.env.BOARD_IMPORT_DRAFT_DIR;
assert.ok(dir);
await db.connect();await contend.connect();
try{
 const manifest=JSON.parse(await readFile(resolve(dir,'forward-replay-proposed.json'),'utf8'));
 for(const [file,hash] of Object.entries(manifest)){
  const bytes=await readFile(file);assert.equal(sha(bytes),hash,file+' source bytes changed');
  console.log('Replay exact source',file);
  await sql(bytes.toString('utf8'));
 }
 // PG stores historical CRLF in two literal routines; source semantics match exact
 // normalized bytes. Other differences fail. Do NOT overwrite functions here.
 for(const [name,hash] of Object.entries(provenance)){
  const {rows}=await sql("select md5(p.prosrc) body,md5(replace(p.prosrc,E'\\r\\n',E'\\n')) lf,md5(replace(replace(p.prosrc,E'\\r\\n',E'\\n'),E'\\n',E'\\r\\n')) crlf from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname||'.'||p.proname=$1",[name]);
  assert.equal(rows.length,1,name+' missing or overloaded');
  const allowed=['public.work_board_access','public.work_board_normalize_column_shape','private.wm_column_access_target_v1'].includes(name)?[rows[0].body,rows[0].crlf]:[rows[0].body];
  assert.ok(allowed.includes(hash),name+' body differs from production');
 }
 for(const [name,hash] of Object.entries(policies)){
  const row=await first("select md5(coalesce(qual,'')||'|'||coalesce(with_check,'')) signature from pg_policies where schemaname='storage' and tablename='objects' and policyname=$1",[name]);
  assert.equal(row?.signature,hash,name+' Storage policy differs');
 }
 assert.deepEqual(await first("select public,file_size_limit::text as file_size_limit from storage.buckets where id='work-board-files'"),{public:false,file_size_limit:'20971520'});
 const actualLifecycle=await first("select md5(pg_get_functiondef('public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint)'::regprocedure)) body");
 assert.equal(actualLifecycle.body,'ea64b1be0b8226d589e7094e2127c7cd','Exact installed group recovery PT409 writer required');
 await verifyBoardStorageDependencyCatalog();
 const indexCtx={db,contend,sql,first,actor,rpc,expect,dir:resolve(dir,'match-index')};
 const priorAcl=await aclSnapshot(),priorBodies=await unchangedBodies(),deadlocksBefore=await dbDeadlocks();
 await benchmark(indexCtx);
 const baselineOld=await verifyMatchModes(indexCtx,'baseline-original',{reproduceExtendedPositionBug:true});
 await positionPhase(indexCtx);
 const baselineFixed=await verifyMatchModes(indexCtx,'baseline-position-fixed');
 assert.deepEqual(baselineFixed.summaries,baselineOld.summaries,'Position correction changed unaffected matching');
 await buildWithSignedWriter(indexCtx,baselineFixed.probe);
 await phase(indexCtx,'patch');
 const baselineDigest=await verifyMatchModes(indexCtx,'baseline-digest');
 assert.deepEqual(baselineDigest.summaries,baselineFixed.summaries,'Digest changed matching parity');
 // Independent product boundary fixture using only the ordinary signed native
 // Board create / import / Storage / cell CAS contracts. No receipt candidate.
 const owner=await actor('native-index-boundary',{role:'admin'});
 const viewer=await actor('native-index-viewer',{role:'viewer'});
 const foreign=await actor('native-index-foreign',{member:false});
 const board=expect(await rpc(owner,'wm_create_board_configured',{p_name:'Disposable native maximum values '+randomUUID(),p_description:'Synthetic',p_columns:[{name:'Files',data_type:'files',config:{}},{name:'Description',data_type:'long_text',config:{}}]}));
 const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
 const filesColumn=(await first("select id from public.work_board_columns where board_id=$1 and name='Files'",[board])).id;
 const longColumn=(await first("select id from public.work_board_columns where board_id=$1 and name='Description'",[board])).id;
 const imported=expect(await rpc(owner,'wm_import_board_wizard_atomic',{p_board_id:board,p_expected_updated_at:(await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev,p_payload:{
  contract:'m143-v1',mappings:[{source:'Item',action:'item'}],newColumns:[],group:{action:'existing',groupId:group},matches:{behavior:'add-new',matchColumnId:'item',scope:'group'},rows:[{title:'Native boundary row',values:{}}]
 }}));
 assert.deepEqual([imported.created,imported.updated,imported.skipped,imported.rejected],[1,0,0,0]);
 const item=(await first("select id from public.work_board_items where board_id=$1 and title='Native boundary row'",[board])).id;
 const files=[],hashes=[];
 const objectPath=path=>'/storage/v1/object/work-board-files/'+path;
 for(let n=0;n<50;n++){
  const id=randomUUID(),path=board+'/'+item+'/file-'+filesColumn+'-'+id;
  const bytes=n===0?Buffer.alloc(20971520,65):Buffer.from('native-index-'+n);
  const name=n===0?'20MiB.txt':('native-'+n+'-'+randomBytes(110).toString('hex')+'.txt');
  assert.ok(name.length<=240);
  expect(await request(objectPath(path),{token:owner.token,body:bytes,headers:{'content-type':'text/plain','x-upsert':'false'}}),[200,201]);
  const stored=await first("select owner_id,metadata->>'mimetype' mime,metadata->>'size' size,to_jsonb(created_at) uploaded from storage.objects where bucket_id='work-board-files' and name=$1",[path]);
  assert.equal(stored.owner_id,owner.id);assert.equal(Number(stored.size),bytes.length);assert.equal(stored.mime,'text/plain');
  files.push({id,path,name,size:bytes.length,mime:'text/plain',uploaded_at:stored.uploaded,uploaded_by:owner.id});hashes.push(sha(bytes));
 }
 assert.equal(new Set(files.map(f=>f.id)).size,50);
 const snapshot=async()=>first(`select to_jsonb(b) board,to_jsonb(i) item,
   (select jsonb_agg(to_jsonb(v) order by column_id) from public.work_board_item_values v where v.item_id=i.id) cells,
   (select count(*)::integer from public.work_board_events e where e.board_id=b.id and e.entity_id=i.id::text and e.event_type='item.cell_updated') events
   from public.work_boards b join public.work_board_items i on i.board_id=b.id where i.id=$1`,[item]);
 const args=(column,value,expected=null)=>({p_item_id:item,p_column_id:column,p_value:value,p_expected_value:expected});
 const native=(person,column,value,expected=null)=>rpc(person,'wm_set_board_cell_if_current',args(column,value,expected));
 const originalState=await snapshot();
 const shortFiles=files.map((f,n)=>({...f,name:'receipt-'+n+'-'+sha(Buffer.from('native-boundary-short-'+n)).slice(0,16)+'.txt'}));
 assert.equal(shortFiles.length,50);
 for(let n=0;n<50;n++){assert.ok(shortFiles[n].name.length<40);assert.deepEqual({...shortFiles[n],name:files[n].name},files[n],'Only display names may vary between payloads');}
 const indexCatalog=async()=> (await sql(`select indexrelid::regclass::text name,pg_get_indexdef(indexrelid) def,indisvalid valid,indisready ready,indislive live
   from pg_index where indrelid='public.work_board_item_values'::regclass order by indexrelid::regclass::text`)).rows;
 const oldIndexCatalog=await indexCatalog();
 assert.deepEqual(oldIndexCatalog.map(i=>i.name.split('.').at(-1)),['work_board_item_values_column_idx','work_board_item_values_match_digest_idx','work_board_item_values_match_text_idx','work_board_item_values_pkey','work_board_item_values_search_prefix_idx','work_board_item_values_search_trgm_idx']);
 assert.ok(oldIndexCatalog.every(i=>i.valid&&i.ready&&i.live),'Pre-retirement indexes must be live, ready and valid');
 // Old unsafe full-value B-tree remains even after digest build/patch. Native
 // moderate values hit the specific v4 B-tree limit; very large values fail
 // earlier at the tuple representation limit. Neither may partially write.
 const assertOldNamed=async(column,value,label)=>{
  const overflow=expect(await native(owner,column,value),500);assert.equal(overflow.code,'54000');
  const named=overflow.message.match(/^index row size (\d+) exceeds btree version 4 maximum 2704 for index "work_board_item_values_match_text_idx"$/);
  assert.ok(named&&Number(named[1])>2704&&Number(named[1])<=8191,label+' must hit exact named old-index limit');
  assert.deepEqual(await snapshot(),originalState,label+' old-index error partially wrote native records');
  return Number(named[1]);
 };
 const shortOverflow=await assertOldNamed(filesColumn,shortFiles,'Short-name 50 files');
 const oversizedFileTuple=expect(await native(owner,filesColumn,files),500);
 assert.equal(oversizedFileTuple.code,'54000');
 const generic=oversizedFileTuple.message.match(/^index row requires (\d+) bytes, maximum size is 8191$/);
 assert.ok(generic&&Number(generic[1])>8191,'Long-name 50-files value must hit exact demonstrated generic tuple limit');
 assert.deepEqual(await snapshot(),originalState,'Long-name 50-file old-index error partially wrote native records');
 const longOverflow=await assertOldNamed(longColumn,longText,'5,000-character text');
 console.log('GENUINE_NATIVE_OLD_INDEX_54000_NO_WRITE_PASS',JSON.stringify({files:50,shortNamedIndexBytes:shortOverflow,longFileTupleBytes:Number(generic[1]),longTextChars:5000,longTextNamedIndexBytes:longOverflow}));
 await phase(indexCtx,'retire');
 await sql("set lock_timeout='5s'");await sql("set statement_timeout='90s'");
 try{await phase(indexCtx,'drop');}finally{await sql('reset lock_timeout');await sql('reset statement_timeout');}
 const indexes=async()=>first(`select to_regclass('public.work_board_item_values_match_text_idx') is null old_gone,
   exists(select 1 from pg_index where indexrelid=to_regclass('public.work_board_item_values_match_digest_idx') and indisvalid and indisready and indislive) digest_valid`);
 const expectedIndexCatalog=oldIndexCatalog.filter(i=>i.name.split('.').at(-1)!=='work_board_item_values_match_text_idx');
 assert.deepEqual(await indexes(),{old_gone:true,digest_valid:true});
 assert.deepEqual(await indexCatalog(),expectedIndexCatalog,'Retirement must remove only named old index, preserve all remaining valid index definitions');
 assert.deepEqual(await snapshot(),originalState,'Index retirement modified native records');
 const verifyFiles=async(expected,label)=>{
  const readback=await first('select value,updated_at::text revision from public.work_board_item_values where item_id=$1 and column_id=$2',[item,filesColumn]);
  assert.deepEqual(readback.value,expected,label+' exact native value');assert.equal(readback.value.length,50);assert.equal(readback.value[0].size,20971520);
  for(let n=0;n<50;n++)assert.equal(sha(expect(await request(objectPath(expected[n].path),{token:owner.token,raw:true}))),hashes[n],label+' signed Storage bytes changed at file '+n);
 };
 const boundaryBefore=await snapshot();
 assert.equal(expect(await native(owner,filesColumn,shortFiles),204),null);
 await verifyFiles(shortFiles,'Short-name 50 files');
 const afterShort=await snapshot();assert.equal(afterShort.events,boundaryBefore.events+1);assert.ok(afterShort.board.updated_at>boundaryBefore.board.updated_at);
 assert.equal(expect(await native(owner,filesColumn,files,shortFiles),204),null);
 await verifyFiles(files,'Long-name 50 files');
 const afterFiles=await snapshot();assert.equal(afterFiles.events,afterShort.events+1);assert.ok(afterFiles.board.updated_at>afterShort.board.updated_at);
 assert.equal(expect(await native(owner,longColumn,longText),204),null);
 const afterLong=await snapshot();assert.equal(afterLong.events,afterFiles.events+1);assert.ok(afterLong.board.updated_at>afterFiles.board.updated_at);
 assert.equal((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,longColumn])).value,longText);
 for(const p of [viewer,foreign]){
  const denial=await native(p,longColumn,'Forbidden',longText);
  expect(denial,[401,403,404]);assert.deepEqual(await snapshot(),afterLong);
 }
 const invalidFiles=await native(owner,filesColumn,[...files,files[0]],files);
 expect(invalidFiles,[400,422]);assert.deepEqual(await snapshot(),afterLong);
 const invalidLong=await native(owner,longColumn,longText+'x',longText);
 expect(invalidLong,[400,422]);assert.deepEqual(await snapshot(),afterLong);
 console.log('GENUINE_NATIVE_BOUNDED_INDEX_LIMITS_PASS',JSON.stringify({files:50,shortAndLongPayloads:true,byteMatches:100,maxAttachmentBytes:20971520,longTextChars:5000,auditDelta:3,viewerForeignDenied:true,invalidBoundariesNoWrite:true}));
 const afterDrop=await verifyMatchModes(indexCtx,'after-old-index-drop');
 assert.deepEqual(afterDrop.summaries,baselineDigest.summaries,'Retirement changed signed matching');
 const beforeRollback=await snapshot();await phase(indexCtx,'rollback');
 assert.deepEqual(await indexes(),{old_gone:true,digest_valid:true});assert.deepEqual(await indexCatalog(),expectedIndexCatalog);
 assert.deepEqual(await snapshot(),beforeRollback,'Safe rollback changed native max values');
 const rollbackMatch=await verifyMatchModes(indexCtx,'safe-rollback');
 assert.deepEqual(rollbackMatch.summaries,baselineFixed.summaries,'Safe rollback changed position or matching semantics');
 // Safe rollback must continue accepting large native values and never
 // recreate the unsafe old index after such values exist.
 const changedText=longText.split('').reverse().join('');
 assert.equal(changedText.length,5000);assert.notEqual(changedText,longText);
 assert.equal(expect(await native(owner,longColumn,changedText,longText),204),null);
 const afterRollbackWrite=await snapshot();assert.equal(afterRollbackWrite.events,beforeRollback.events+1);
 assert.deepEqual((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,filesColumn])).value,files);
 assert.equal((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,longColumn])).value,changedText);
 await phase(indexCtx,'patch');assert.deepEqual(await indexes(),{old_gone:true,digest_valid:true});assert.deepEqual(await indexCatalog(),expectedIndexCatalog);
 assert.deepEqual(await snapshot(),afterRollbackWrite);
 assert.equal(await dbDeadlocks(),deadlocksBefore,'Deadlocks increased');
 assert.deepEqual(await aclSnapshot(),priorAcl,'Existing ACL/Storage/trigger metadata changed');
 assert.deepEqual(await unchangedBodies(),priorBodies,'Unrelated routine body changed');
 await verifyBoardStorageDependencyCatalog();
 console.log('GENUINE_INDEX_POSITION_NATIVE_SAFE_ROLLBACK_CERTIFIED',{index:true,position:true,nativeFiles:true,longText:true,rollback:true,aclUnchanged:true});
}finally{await contend.end();await db.end();}
