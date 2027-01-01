// DRAFT: actual GoTrue/PostgREST/Storage, Stage-G disposable stack only.
// This uses reviewed, hash-pinned proposed forward replay. Never skip failed
// migration preconditions; full source replay remains UNVERIFIED until CI.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {longText,phase,positionPhase,benchmark,verifyMatchModes,buildWithSignedWriter} from './match-index/index-acceptance.mjs';
import {createRetryLogObserver} from './retry-log-observer.mjs';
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
const unchangedBodies=async()=> (await sql(`select n.nspname||'.'||p.proname identity,md5(p.prosrc) body from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname||'.'||p.proname=any($1::text[]) order by identity`,[Object.keys(provenance).filter(name=>!['public.wm_import_board_wizard_atomic','public.wm_import_board_wizard_extended_atomic','public.wm_spreadsheet_board_batch_once'].includes(name))])).rows;
const privateAcl=async()=>{
 const {rows}=await sql(`select n.nspname||'.'||p.proname identity, p.prosecdef, has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
  has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('service_role',p.oid,'EXECUTE') service,
  exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE') world
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname in ('wm_spreadsheet_attachment_scope','wm_spreadsheet_attachment_rows_v1','wm_spreadsheet_attachment_save_v1') order by identity`);
 assert.equal(rows.length,3);
 for(const r of rows){assert.equal(r.anon,false);assert.equal(r.service,false);assert.equal(r.world,false);assert.equal(r.authenticated,r.identity.startsWith('public.'));assert.equal(r.prosecdef,r.identity.startsWith('public.'));}
 const receipt=await first(`select c.relrowsecurity,has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') authenticated,
  has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') anon,has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE') service
  from pg_class c where c.oid='private.wm_spreadsheet_attachment_receipts_v1'::regclass`);
 assert.deepEqual(receipt,{relrowsecurity:true,authenticated:false,anon:false,service:false});
};
const dbDeadlocks=async()=>Number((await first("select deadlocks::text from pg_stat_database where datname=current_database()")).deadlocks);
const dbRollbacks=async()=>{await sql('select pg_stat_clear_snapshot()');return Number((await first("select xact_rollback::text from pg_stat_database where datname=current_database()")).xact_rollback);};
const dir=process.env.BOARD_IMPORT_DRAFT_DIR;
assert.ok(dir);
await db.connect();await contend.connect();
try{
 // Validate the existing local administration/logging path and immediately
 // restore it before any 66-source forward replay, expensive benchmark or
 // candidate installation. The historical Stage-G stack already exists.
 const logPreflight=await createRetryLogObserver(sql);
 await logPreflight.restore();
 console.log('DISPOSABLE_LOG_PRE_FORWARD_REPLAY_PASS');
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
 await benchmark(indexCtx);
 const baselineOld=await verifyMatchModes(indexCtx,'baseline-original',{reproduceExtendedPositionBug:true});
 await positionPhase(indexCtx);
 const baselineFixed=await verifyMatchModes(indexCtx,'baseline-position-fixed');
 assert.deepEqual(baselineFixed.summaries,baselineOld.summaries,'Position correction changed unaffected matching or final row reconciliation');
 await buildWithSignedWriter(indexCtx,baselineFixed.probe);
 await phase(indexCtx,'patch');
 const baselineNew=await verifyMatchModes(indexCtx,'baseline-digest');
 assert.deepEqual(baselineNew.summaries,baselineFixed.summaries,'Baseline signed matching changed');
 await phase(indexCtx,'rollback'); // safe index rollback with fixed position semantics
 await positionPhase(indexCtx,true); // restore both exact registered writers ONLY before unchanged disposable attachment candidate
 const priorAcl=await aclSnapshot(), priorBodies=await unchangedBodies();
 const deadlocksBefore=await dbDeadlocks();
 const candidate=await readFile(resolve(dir,'candidate-lock-review.sql'));
 assert.equal(sha(candidate),'e3dcb1bcd42ab9d1253815cfa0579f04dd6d5f530a0ac32f2e87e55df847c317');
 await sql(candidate.toString('utf8'));await sql("notify pgrst,'reload schema'");
 assert.deepEqual(await aclSnapshot(),priorAcl,'Existing routine ACL, triggers, Storage policy/bucket definitions changed');
 assert.deepEqual(await unchangedBodies(),priorBodies,'Existing unrelated routine bodies changed');
 await privateAcl();
 await verifyBoardStorageDependencyCatalog();
 const owner=await actor('owner',{role:'admin'}),viewer=await actor('viewer',{role:'viewer'}),foreign=await actor('foreign',{member:false});
 const requestId=randomUUID(),boardName='Disposable attachment import '+randomUUID();
 const folderId=randomUUID(),currentTree=expect(await rpc(owner,'apsyntra_content_tree_read',{p_workspace_id:ws}));
 assert.equal(currentTree.workspaceId,ws);
 expect(await rpc(owner,'apsyntra_content_tree_set',{p_workspace_id:ws,p_tree:[...currentTree.tree,{k:'folder',id:folderId,name:'Disposable attachment import folder',color:null,children:[]}],p_revision:currentTree.revision}));
 const createArgs={p_request_id:requestId,p_workspace_id:ws,p_folder_id:folderId,p_name:boardName,p_description:'Disposable genuine attachment test',p_primary_label:'Item',p_columns:[{name:'Receipts',data_type:'files',config:{}}],p_source_digest:sha(Buffer.from(boardName))};
 const board=expect(await rpc(owner,'wm_spreadsheet_board_create_once',createArgs));
 assert.equal(expect(await rpc(owner,'wm_spreadsheet_board_create_once',createArgs)),board);
 const tree=expect(await rpc(owner,'apsyntra_content_tree_read',{p_workspace_id:ws}));
 assert.deepEqual(tree.tree.find(x=>x.id===folderId)?.children,[{k:'board',id:board}]);
 const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
 const col=(await first("select id from public.work_board_columns where board_id=$1 and data_type='files'",[board])).id;
 await sql("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'viewer',$3) on conflict(board_id,user_id) do update set role='viewer'",[board,viewer.id,owner.id]);
 const scope={p_workspace_id:ws,p_request_id:requestId,p_board_id:board};
 const payload=(start,contract)=>({contract,mappings:[{source:'Item',action:'item'}],rows:[{title:'Identical',values:{}},{title:'Identical',values:{}}],newColumns:[],group:{action:'existing',groupId:group},matches:{behavior:'add-new',scope:'board'},attachmentRowStart:start});
 const batch=async(start,contract)=>{
  const rev=(await first('select updated_at::text as updated_at from public.work_boards where id=$1',[board])).updated_at;
  const args={...scope,p_expected_updated_at:rev,p_payload:payload(start,contract)};
  const firstReceipt=expect(await rpc(owner,'wm_spreadsheet_board_batch_once',args));
  assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_board_batch_once',args)),firstReceipt);
  return firstReceipt;
 };
 const a=await batch(0,'m143-v1'),b=await batch(2,'m143-v2');
 const map=expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope));
 assert.deepEqual(map.rows.map(x=>x.itemId),[...a.createdItemIds,...b.createdItemIds]);
 assert.equal(new Set(map.rows.map(x=>x.itemId)).size,4);
 assert.equal(Number((await first('select count(*) from public.work_board_items where board_id=$1',[board])).count),4);
 const [row0,row1,row2,row3]=map.rows;
 const keepGroup=expect(await rpc(owner,'wm_add_board_group',{p_board_id:board,p_title:'Keep active during recovery'}));
 assert.notEqual(keepGroup,group);
 const upload=async(row,bytes,name='same-name.txt',targetColumn=col)=>{
  const id=randomUUID(),path=board+'/'+row.itemId+'/file-'+targetColumn+'-'+id;
  expect(await request('/storage/v1/object/work-board-files/'+path,{token:owner.token,body:bytes,headers:{'content-type':'text/plain','x-upsert':'false'}}),[200,201]);
  const downloaded=expect(await request('/storage/v1/object/authenticated/work-board-files/'+path,{token:owner.token,raw:true}));
  assert.equal(sha(downloaded),sha(bytes));assert.deepEqual(downloaded,bytes);
  const collision=await request('/storage/v1/object/work-board-files/'+path,{token:owner.token,body:Buffer.from('other'),headers:{'content-type':'text/plain','x-upsert':'false'}});
  assert.ok([400,409].includes(collision.status));
  assert.deepEqual(expect(await request('/storage/v1/object/authenticated/work-board-files/'+path,{token:owner.token,raw:true})),bytes);
  return {id,path,name,mime:'text/plain',size:bytes.length,sha256:sha(bytes)};
 };
 const saveArgs=(row,files,targetColumn=col)=>({...scope,p_row_ordinal:row.ordinal,p_item_id:row.itemId,p_column_id:targetColumn,p_files:files});
 const files=await Promise.all([upload(row0,Buffer.from('first')),upload(row0,Buffer.from('second'))]);
 assert.notEqual(files[0].path,files[1].path);
 const before=async row=>(await first("select count(*) from public.work_board_events where board_id=$1 and entity_id=$2 and event_type='item.cell_updated'",[board,row.itemId])).count;
 const started=await before(row0);
 const saved=expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,files)));
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,files))),saved);
 assert.equal(Number(await before(row0)),Number(started)+1);
 assert.deepEqual((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[row0.itemId,col])).value,saved.files);
 for(const f of files)assert.equal(sha(expect(await request('/storage/v1/object/authenticated/work-board-files/'+f.path,{token:viewer.token,raw:true}))),f.sha256);
 for(const person of [viewer,foreign,null]){
  expect(await rpc(person,'wm_spreadsheet_attachment_rows_v1',scope),[401,403,404]);
  expect(await rpc(person,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,files)),[401,403,404]);
 }
 const storageObject=p=>'/storage/v1/object/authenticated/work-board-files/'+p;
 const remove=(person,path)=>request('/storage/v1/object/work-board-files',{token:person?.token||anon,method:'DELETE',body:{prefixes:[path]}});
 // Storage may return a successful empty deletion response for RLS-hidden
 // objects; verify row and bytes, not merely the HTTP status.
 expect(await request(storageObject(files[0].path),{token:foreign.token,raw:true}),[400,401,403,404]);
 for(const person of [viewer,foreign,null]){
  expect(await remove(person,files[0].path),[200,400,401,403,404]);
  assert.equal(sha(expect(await request(storageObject(files[0].path),{token:owner.token,raw:true}))),files[0].sha256);
 }
 // Imported configured columns preserve their existing col_ key, which is
 // intentionally not eligible for the custom: / custom_ signed policy API.
 const manager=await actor('column-manager',{role:'admin'});
 assert.equal(expect(await rpc(manager,'work_board_access',{p_board_id:board,p_required:'manage'})),true);
 const managerContext=expect(await rpc(manager,'wm_auth_access_context'));
 assert.equal(managerContext.user_id,manager.id);assert.equal(managerContext.workspace_id,ws);
 const importedColumn=await first('select column_key,data_type,system_key,required from public.work_board_columns where id=$1 and board_id=$2',[col,board]);
 assert.match(importedColumn.column_key,/^col_[a-f0-9]{32}$/);assert.equal(importedColumn.data_type,'files');assert.equal(importedColumn.system_key,null);assert.equal(importedColumn.required,false);
 assert.equal((await first('select private.wm_column_access_target_v1($1,$2) eligible',[board,col])).eligible,false);
 const receiptState=async column=>({cell:(await first('select to_jsonb(v) cell from public.work_board_item_values v where item_id=$1 and column_id=$2',[row0.itemId,column])).cell,
  receipt:(await first('select to_jsonb(r) receipt from private.wm_spreadsheet_attachment_receipts_v1 r where actor_id=$1 and workspace_id=$2 and request_id=$3 and row_ordinal=0 and column_id=$4',[owner.id,ws,requestId,column])).receipt});
 const importedOriginal=await receiptState(col);
 const importedRev=(await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev;
 for(const mode of ['edit','view']){
  const args={p_board_id:board,p_column_id:col,p_expected_updated_at:importedRev,p_mode:mode};
  expect(await rpc(manager,'wm_board_column_access_read_v1',args),403);
  expect(await rpc(manager,'wm_board_column_access_set_v1',{...args,p_allowed_user_ids:[]}),403);
 }
 assert.equal((await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev,importedRev);
 assert.deepEqual(await receiptState(col),importedOriginal);
 const importedIndicators=expect(await rpc(manager,'wm_board_column_access_indicators_v2',{p_board_id:board}));
 assert.ok(!importedIndicators.rows.some(r=>r.column_id===col));
 console.log('SIGNED_IMPORTED_COL_KEY_POLICY_INELIGIBLE_PASS');
 // Create a separate ordinary eligible Files column using current signed native
 // schema API. Never change the imported key or directly insert an ACL target.
 const custom=expect(await rpc(owner,'wm_board_schema_mutate',{p_board_id:board,p_expected_updated_at:importedRev,p_action:'create',p_column_id:null,p_name:'Disposable eligible Files ACL',p_data_type:'files',p_config:{},p_visible:true,p_confirm_delete:false}));
 assert.equal(custom.board_id,board);assert.equal(custom.action,'create');const aclCol=custom.column_id;
 assert.notEqual(aclCol,col);
 const aclShape=await first('select column_key,data_type,system_key,required from public.work_board_columns where id=$1 and board_id=$2',[aclCol,board]);
 assert.match(aclShape.column_key,/^custom:[a-f0-9-]{36}$/);assert.equal(aclShape.data_type,'files');assert.equal(aclShape.system_key,null);assert.equal(aclShape.required,false);
 assert.equal((await first('select private.wm_column_access_target_v1($1,$2) eligible',[board,aclCol])).eligible,true);
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope)),map);
 const aclFiles=[await upload(row0,Buffer.from('eligible Files policy fixture'),'eligible-policy.txt',aclCol)];
 const aclEventBefore=Number(await before(row0));
 const aclSaved=expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,aclFiles,aclCol)));
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,aclFiles,aclCol))),aclSaved);
 assert.equal(aclSaved.columnId,aclCol);assert.equal(aclSaved.itemId,row0.itemId);assert.equal(Number(await before(row0)),aclEventBefore+1);
 assert.deepEqual(await receiptState(col),importedOriginal);
 assert.deepEqual((await receiptState(aclCol)).cell.value,aclSaved.files);
 const historicalState=async()=>({imported:await receiptState(col),eligible:await receiptState(aclCol),events:Number(await before(row0))});
 const historical=await historicalState();
 const scopePolicy=async mode=>({p_board_id:board,p_column_id:aclCol,p_expected_updated_at:(await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev,p_mode:mode});
 const policyRead=async(person,mode='edit')=>rpc(person,'wm_board_column_access_read_v1',await scopePolicy(mode));
 const policySet=async(person,allowed,mode='edit')=>rpc(person,'wm_board_column_access_set_v1',{...await scopePolicy(mode),p_allowed_user_ids:allowed});
 const indicator=async person=>{const data=expect(await rpc(person,'wm_board_column_access_indicators_v2',{p_board_id:board}));
  assert.equal(data.board_id,board);const view=data.rows.find(r=>r.column_id===aclCol);assert.ok(view,'Files v2 capability missing');
  assert.equal(view.access_supported,true);assert.equal(view.duplicate_supported,false);assert.equal(view.view_restricted,false);return view;};
 const confirmPolicy=async allowed=>{const r=expect(await policySet(manager,allowed));assert.equal(r.mode,'edit');assert.equal(r.supported,true);assert.equal(r.restricted,allowed!==null);assert.deepEqual(r.allowed_user_ids,allowed);
  const read=expect(await policyRead(manager));assert.equal(read.restricted,allowed!==null);assert.deepEqual(read.allowed_user_ids,allowed);assert.deepEqual(await historicalState(),historical);};
 const assertDenied=async()=>{expect(await rpc(owner,'wm_set_board_cell_if_current',{p_item_id:row0.itemId,p_column_id:aclCol,p_value:aclSaved.files,p_expected_value:aclSaved.files}),403);
  expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,aclFiles,aclCol)),403);assert.deepEqual(await historicalState(),historical);};
 const assertReceipt=async()=>{assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,aclFiles,aclCol))),aclSaved);assert.deepEqual(await historicalState(),historical);};
 const defaultPolicy=expect(await policyRead(manager));assert.equal(defaultPolicy.restricted,false);assert.equal(defaultPolicy.allowed_user_ids,null);
 assert.equal((await indicator(manager)).editing_allowed,true);
 for(const person of [manager,owner]){expect(await policyRead(person,'view'),403);expect(await policySet(person,[],'view'),403);}
 const columnsBeforeDuplicate=(await sql('select id from public.work_board_columns where board_id=$1 order by id',[board])).rows;
 const duplicateScope=await scopePolicy('edit');delete duplicateScope.p_mode;
 expect(await rpc(manager,'wm_board_column_duplicate_v1',{...duplicateScope,p_with_values:false}),403);
 assert.deepEqual((await sql('select id from public.work_board_columns where board_id=$1 order by id',[board])).rows,columnsBeforeDuplicate);
 assert.deepEqual(await historicalState(),historical);
 // Role/membership fixtures are confined to disposable DB; all column policy
 // operations use real signed RPC requests, not fixture table mutations.
 await sql("update public.apsyntra_crm_platform_roles set role='viewer' where workspace_id=$1 and user_id=$2",[ws,owner.id]);
 expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope),403);
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,aclFiles,aclCol)),403);
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,files)),403);
 assert.deepEqual(await historicalState(),historical);
 await sql("update public.apsyntra_crm_platform_roles set role='employee' where workspace_id=$1 and user_id=$2",[ws,owner.id]);
 expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope)); // genuine Board edit, no manager bypass
 expect(await policyRead(owner),403);expect(await policySet(owner,[]),403);
 await confirmPolicy([owner.id]);assert.equal((await indicator(owner)).editing_allowed,true);await assertReceipt();
 await confirmPolicy([]);assert.equal((await indicator(owner)).editing_restricted,true);assert.equal((await indicator(owner)).editing_allowed,false);
 assert.equal((await indicator(manager)).editing_allowed,true);await assertDenied();
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,files))),saved);assert.deepEqual(await historicalState(),historical);
 // Manager bypass is existing behavior even for the same actor's historical receipt.
 await sql("update public.apsyntra_crm_platform_roles set role='admin' where workspace_id=$1 and user_id=$2",[ws,owner.id]);
 assert.equal((await indicator(owner)).editing_allowed,true);await assertReceipt();
 await sql("update public.apsyntra_crm_platform_roles set role='employee' where workspace_id=$1 and user_id=$2",[ws,owner.id]);
 await assertDenied();
 await confirmPolicy([owner.id]);assert.equal((await indicator(owner)).editing_allowed,true);await assertReceipt();
 await confirmPolicy(null);assert.equal((await indicator(owner)).editing_restricted,false);assert.equal((await indicator(owner)).editing_allowed,true);await assertReceipt();
 console.log('SIGNED_FILES_EDIT_POLICY_REVOKE_RESTORE_PASS');
 // Files view ACL remains unsupported: inject only a clearly labeled invalid
 // private catalog negative control to prove the existing visibility guard.
 await sql("insert into private.wm_status_view_acl_v1(column_id,board_id,allowed_user_ids,changed_by) values($1,$2,'{}'::uuid[],$3)",[aclCol,board,owner.id]);
 try{await assertDenied();}finally{await sql('delete from private.wm_status_view_acl_v1 where column_id=$1',[aclCol]);}
 await sql("update public.apsyntra_crm_platform_roles set role='admin' where workspace_id=$1 and user_id=$2",[ws,owner.id]);
 await assertReceipt();
 const conflictSnapshot=async row=>first(`select to_jsonb(i) item,to_jsonb(b) board,
    (select to_jsonb(v) from public.work_board_item_values v where v.item_id=i.id and v.column_id=$2) cell,
    (select jsonb_agg(to_jsonb(r) order by r.actor_id,r.workspace_id,r.request_id,r.row_ordinal,r.column_id)
       from private.wm_spreadsheet_attachment_receipts_v1 r where r.item_id=i.id and r.column_id=$2) receipts,
    (select count(*)::integer from public.work_board_events where entity_id=i.id::text and board_id=b.id and event_type='item.cell_updated') events
    from public.work_board_items i join public.work_boards b on b.id=i.board_id where i.id=$1`,[row.itemId,col]);
 const pt409=async(row,files,description,verifyRollback=false)=>{
  const snapshotBefore=await conflictSnapshot(row);
  let observer=null,window=null,rollbackSeries=[],observed=null,httpAccessLogs=null;
  try{
   if(verifyRollback){
    // Database-wide stats can contain deferred rollbacks from earlier denied
    // requests in other pooled backends. Record their series, but certify this
    // exact request from the actual server statement + SQLSTATE log window.
    observer=await createRetryLogObserver(sql);
    for(let sample=0;sample<5;sample++){rollbackSeries.push(await dbRollbacks());await new Promise(r=>setTimeout(r,500));}
    window=await observer.start();
   }
   const httpSince=new Date().toISOString();
   const started=performance.now(),response=await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row,files));
   const elapsed=performance.now()-started;
   assert.equal(response.status,409,description);assert.equal(response.body.code,'PT409',description);
   if(observer)assert.equal(response.body.message,'Attachment import is busy; review before retrying',description);
   assert.ok(elapsed<4000,description+' conflict was unbounded: '+elapsed);
   assert.deepEqual(await conflictSnapshot(row),snapshotBefore,description+' cell, item, Board revision, receipts or audit changed on conflict');
   if(observer){
    // Keep contender held through the entire response and quiet log window.
    await new Promise(r=>setTimeout(r,1200));
    observed=observer.assertConflictLog(await observer.finish(window));
    httpAccessLogs=observer.restCount(httpSince);
    for(let sample=0;sample<5;sample++){rollbackSeries.push(await dbRollbacks());await new Promise(r=>setTimeout(r,500));}
   }
   console.log('SIGNED_ATTACHMENT_PT409',JSON.stringify({description,elapsedMs:Math.round(elapsed),httpRequests:1,httpAccessLogs,actualServer:observed,globalRollbackSamples:rollbackSeries,globalRollbackDelta:rollbackSeries.length?rollbackSeries.at(-1)-rollbackSeries[0]:null,auditDelta:0,recordsAndRevisionsUnchanged:true}));
  }finally{if(observer)await observer.restore();}
 };
 const signedTransaction=async(person,callback)=>{
  await contend.query('begin');
  try{
   const claims=JSON.parse(Buffer.from(person.token.split('.')[1],'base64url'));
   await contend.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)]);
   await contend.query('set local role authenticated');
   await callback();await contend.query('commit');
  }catch(e){await contend.query('rollback');throw e;}
 };
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row1,files)),[400,403,409]);
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row0,[{...files[0],name:'changed'}])),409);
 // Deterministic competing ordinary writer locks item via REAL CAS before
 // attachment request. Hold transaction to force bounded PT409, then commit.
 const next=await upload(row1,Buffer.from('row1'));
 await contend.query('begin');
 try{
  const claims=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url'));
  await contend.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)]);
  await contend.query('set local role authenticated');
  await contend.query('select public.wm_set_board_cell_if_current($1,null,to_jsonb($2::text),to_jsonb($3::text))',[row1.itemId,'newer ordinary edit','Identical']);
  await pt409(row1,[next],'ordinary signed CAS held',true);
 }finally{await contend.query('commit');}
 assert.equal((await first('select title from public.work_board_items where id=$1',[row1.itemId])).title,'newer ordinary edit');
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row1,[next])));
 // Deterministically hold Board first as recovery does. No unbounded wait.
 const recoveryFile=await upload(row2,Buffer.from('recovery contention'));
 await signedTransaction(owner,async()=>{
  const {rows}=await contend.query("select public.wm_board_lifecycle_v2($1,'archive','active') receipt",[board]);
  assert.equal(rows[0].receipt.status,'archived');
  await pt409(row2,[recoveryFile],'actual signed Board archive held');
 });
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row2,[recoveryFile])),[401,403]);
 assert.equal(expect(await rpc(owner,'wm_board_lifecycle_v2',{p_board_id:board,p_action:'restore',p_expected_status:'archived'})).status,'active');
 assert.equal(sha(expect(await request(storageObject(recoveryFile.path),{token:owner.token,raw:true}))),recoveryFile.sha256);
 // Exact same request racing: one physical save; both may get receipt, one may get PT409.
 const beforeRace=Number(await before(row2));
 const results=await Promise.all([rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row2,[recoveryFile])),rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row2,[recoveryFile]))]);
 assert.ok(results.some(r=>r.status===200));assert.ok(results.every(r=>[200,409].includes(r.status)));
 const recovered=expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row2,[recoveryFile])));
 for(const r of results.filter(r=>r.status===200))assert.deepEqual(r.body,recovered);
 assert.equal(Number(await before(row2)),beforeRace+1);
 // Recovery group-first and Storage DELETE row contention must return one bounded
 // PT409, not wait for a cycle. The held row is the exact lock used by the
 // current registered recovery/delete pathways; rollback preserves test data.
 const third=await upload(row3,Buffer.from('storage and group contention'));
 for(const [statement,args] of [
  ['select id from public.work_board_groups where id=$1 for update',[group]],
  ['select id from public.work_board_columns where id=$1 for update',[col]],
  ["select id from storage.objects where bucket_id='work-board-files' and name=$1 for update",[third.path]]
 ]){
  await contend.query('begin');
  try{
   await contend.query(statement,args);
   const conflict=await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,[third]));assert.equal(conflict.status,409);assert.equal(conflict.body.code,'PT409');
  }finally{await contend.query('rollback');}
 }
 // Real signed group lifecycle takes the real Board/membership/group/item locks.
 const groupVersion=await first('select updated_at::text revision from public.work_board_groups where id=$1',[group]);
 const groupCount=Number((await first('select count(*) from public.work_board_items where group_id=$1',[group])).count);
 let archived;
 await signedTransaction(owner,async()=>{
  const {rows}=await contend.query("select public.wm_r143_group_lifecycle_v2($1,$2,$3,$4,'archive',$5) receipt",[ws,board,group,groupVersion.revision,groupCount]);
  archived=rows[0].receipt;assert.equal(archived.action,'archive');
  await pt409(row3,[third],'actual signed group archive held');
 });
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,[third])),[401,403]);
 // Existing Storage recovery policy does not permit DELETE on an archived
 // group; actual HTTP denial may be empty success. Re-read after restore.
 expect(await remove(owner,third.path),[200,400,401,403,404]);
 assert.equal(expect(await rpc(owner,'wm_r143_group_lifecycle_v2',{p_workspace_id:ws,p_board_id:board,p_group_id:group,p_expected_updated_at:archived.updatedAt,p_action:'restore',p_expected_item_count:null})).action,'restore');
 assert.equal(sha(expect(await request(storageObject(third.path),{token:owner.token,raw:true}))),third.sha256);
 // Confirm actual Storage DELETE overlaps the precise object lock, rather
 // than simulate a deletion. Wait until PG reports its blocker; do not use
 // sleeps to infer contention. After releasing, verify ordinary deletion
 // succeeds, and the receipt writer refuses an absent object without a write.
 const disposableDelete=await upload(row3,Buffer.from('actual concurrent delete'));
 await contend.query('begin');let deletion;
 try{
  const {rows}=await contend.query('select pg_backend_pid() pid');const blocker=rows[0].pid;
  await contend.query("select id from storage.objects where bucket_id='work-board-files' and name=$1 for update",[disposableDelete.path]);
  deletion=remove(owner,disposableDelete.path);
  let blocked=false;
  for(let attempt=0;attempt<80;attempt++){
   const state=await first("select exists(select 1 from pg_stat_activity where pid<>pg_backend_pid() and $1=any(pg_blocking_pids(pid)) and query ilike '%objects%') blocked",[blocker]);
   if(state.blocked){blocked=true;break;}await new Promise(r=>setTimeout(r,50));
  }
  assert.ok(blocked,'Actual Storage DELETE did not wait on the object lock');
  await pt409(row3,[disposableDelete],'actual Storage DELETE object held');
 }finally{await contend.query('rollback');}
 expect(await deletion,200);
 assert.equal(Number((await first("select count(*) from storage.objects where bucket_id='work-board-files' and name=$1",[disposableDelete.path])).count),0);
 const beforeAbsent=Number(await before(row3));
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,[disposableDelete])),[401,403]);
 assert.equal(Number(await before(row3)),beforeAbsent);
 const oversized=await request('/storage/v1/object/work-board-files/'+board+'/'+row3.itemId+'/file-'+col+'-'+randomUUID(),{
  token:owner.token,body:Buffer.alloc(20971521),headers:{'content-type':'text/plain','x-upsert':'false'}});
 assert.ok([400,413].includes(oversized.status));
 const boundary=await upload(row3,Buffer.alloc(20971520,65),'20MiB.txt');
 const duplicates=Array.from({length:51},()=>third);
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,duplicates)),400);
 const many=[third,boundary];
 for(let n=2;n<50;n++)many.push(await upload(row3,Buffer.from('bounded-'+n)));
 const tooLargeBefore=Number(await before(row3));
 const originalOverflow=await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,many));
 const overflow=expect(originalOverflow,500);assert.equal(overflow.code,'54000');assert.match(overflow.message,/work_board_item_values_match_text_idx/);
 assert.equal(Number(await before(row3)),tooLargeBefore);
 assert.equal(await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[row3.itemId,col]),undefined);
 assert.equal(Number((await first('select count(*) from private.wm_spreadsheet_attachment_receipts_v1 where actor_id=$1 and workspace_id=$2 and request_id=$3 and row_ordinal=$4 and column_id=$5',[owner.id,ws,requestId,row3.ordinal,col])).count),0);
 const longColumn=expect(await rpc(owner,'wm_board_schema_mutate',{p_board_id:board,p_expected_updated_at:(await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev,p_action:'create',p_column_id:null,p_name:'Disposable maximum long text',p_data_type:'long_text',p_config:{},p_visible:true,p_confirm_delete:false})).column_id;
 const longArgs={p_item_id:row3.itemId,p_column_id:longColumn,p_value:longText,p_expected_value:null};
 const longOverflow=expect(await rpc(owner,'wm_set_board_cell_if_current',longArgs),500);
 assert.equal(longOverflow.code,'54000');assert.match(longOverflow.message,/work_board_item_values_match_text_idx/);
 assert.equal(await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[row3.itemId,longColumn]),undefined);
 assert.equal(Number(await before(row3)),tooLargeBefore);
 console.log('GENUINE_ORIGINAL_INDEX_54000_REPRODUCED files=50 longText=5000');
 const attachmentOld=await verifyMatchModes(indexCtx,'attachment-original',{reproduceExtendedPositionBug:true});
 await positionPhase(indexCtx);
 const attachmentFixed=await verifyMatchModes(indexCtx,'attachment-position-fixed');
 assert.deepEqual(attachmentFixed.summaries,attachmentOld.summaries,'Attachment position correction changed unaffected matching');
 await phase(indexCtx,'patch');await phase(indexCtx,'retire');
 await sql("set lock_timeout='5s'");await sql("set statement_timeout='90s'");
 try{await phase(indexCtx,'drop');}finally{await sql('reset lock_timeout');await sql('reset statement_timeout');}
 assert.equal((await first("select to_regclass('public.work_board_item_values_match_text_idx') is null gone")).gone,true);
 const attachmentNew=await verifyMatchModes(indexCtx,'attachment-digest');
 assert.deepEqual(attachmentNew.summaries,attachmentFixed.summaries,'Attachment signed matching changed');
 assert.deepEqual(attachmentNew.summaries,baselineFixed.summaries,'Receipt extension changed ordinary matching');
 const boundaryReceipt=expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,many)));
 assert.equal(boundaryReceipt.files.length,50);
 assert.equal(boundaryReceipt.files.find(f=>f.id===boundary.id).size,20971520);
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,many))),boundaryReceipt);
 assert.equal(Number(await before(row3)),tooLargeBefore+1);
 assert.deepEqual((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[row3.itemId,col])).value,boundaryReceipt.files);
 assert.deepEqual(boundaryReceipt.selectedHashes,many.map(f=>({id:f.id,sha256:f.sha256})));
 assert.equal(expect(await rpc(owner,'wm_set_board_cell_if_current',longArgs),204),null,'Void CAS must have no response body');
 assert.equal((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[row3.itemId,longColumn])).value,longText);
 assert.equal(Number(await before(row3)),tooLargeBefore+2);
 console.log('GENUINE_BOUNDED_INDEX_50_FILES_AND_MAX_LONG_TEXT_PASS');
 await phase(indexCtx,'rollback'); // safe functional rollback; digest index remains, never restore dangerous old index
 const rollbackMatch=await verifyMatchModes(indexCtx,'safe-rollback');
 assert.deepEqual(rollbackMatch.summaries,attachmentFixed.summaries,'Safe rollback ordinary matching changed');
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,many))),boundaryReceipt);
 assert.equal((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[row3.itemId,longColumn])).value,longText);
 assert.equal(Number(await before(row3)),tooLargeBefore+2);
 await phase(indexCtx,'patch');
 console.log('GENUINE_SAFE_ROLLBACK_RETAINS_LARGE_VALUES_AND_RECEIPT_PASS');
 // Revocation checked on original signed token; no new writes permitted.
 assert.equal(await dbDeadlocks(),deadlocksBefore,'Deadlock counter increased during tested fixture');
 assert.deepEqual(await aclSnapshot(),priorAcl,'Existing access and policy changed during signed tests');
 assert.deepEqual(await unchangedBodies(),priorBodies,'Existing unrelated routine bodies changed during signed tests');
 await verifyBoardStorageDependencyCatalog();
 const uid=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id;
 await sql('delete from auth.sessions where id=$1',[uid]);
 expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope),[401,403]);
 expect(await rpc(owner,'wm_spreadsheet_attachment_save_v1',saveArgs(row3,files)),[401,403]);
 console.log('REVIEW_SIGNED_ATTACHMENT_CORE_PASS',JSON.stringify({fourDistinctRows:true,bytes:true,collision:true,replay:true,ordinaryConflict:true,actualBoardArchive:true,actualGroupArchive:true,actualStorageDelete:true,zeroDeadlocks:true,unchangedAcl:true,importedColumnPolicyIneligible:true,signedEligibleFilesEditPolicy:true,filesViewAndDuplicateDenied:true,signedRoleRevoked:true,privateAclNegativeControls:true,duplicateReceipt:true,denials:true}));
 // Further exact browser, actual complete archive and Storage-delete RPC
 // concurrency, all ACL checks and full scope fingerprint remain required.
}finally{await contend.end();await db.end();}
