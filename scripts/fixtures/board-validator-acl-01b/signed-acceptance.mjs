// DRAFT: actual GoTrue/PostgREST/Storage, Stage-G disposable stack only.
// This uses reviewed, hash-pinned proposed forward replay. Never skip failed
// migration preconditions; full source replay remains UNVERIFIED until CI.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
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
 'public.wm_import_board_wizard_extended_atomic':'f9341dac934b53d09b45576ac3bee54a',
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
 // Three exact LF source routine bodies were installed with CRLF function bodies.
 // Accept that line-ending-only equivalent and no other body differences.
 for(const row of rows){
  const expected=boardStorageDependencies.find(d=>d.identity===row.identity&&d.args===row.args);
  if(expected&&['private.wm_is_workspace_board_admin','private.wm_board_shared_rules_v1','private.wm_column_access_target_v1'].includes(row.identity)&&row.crlf===expected.body)row.body=row.crlf;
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
const unchangedBodies=async()=> (await sql(`select n.nspname||'.'||p.proname identity,md5(p.prosrc) body from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname||'.'||p.proname=any($1::text[]) order by identity`,[Object.keys(provenance)])).rows;
const dbDeadlocks=async()=>Number((await first("select deadlocks::text from pg_stat_database where datname=current_database()")).deadlocks);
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


 const expectedTeam=JSON.parse(await readFile(resolve(dir,'team-typed-catalog-expected.json'),'utf8'));
 async function verifyTeamCatalog(afterAcl=false){
  const rows=(await sql(`select n.nspname||'.'||p.proname identity,pg_get_function_identity_arguments(p.oid) args,
   md5(replace(pg_get_functiondef(p.oid),E'\\r\\n',E'\\n')) normalized_definition_md5,r.rolname owner,p.prosecdef,p.provolatile,p.proconfig,
   coalesce((select jsonb_agg(jsonb_build_array(a.grantor::regrole::text,case when a.grantee=0 then 'PUBLIC' else a.grantee::regrole::text end,a.privilege_type,a.is_grantable) order by a.grantee,a.grantor) from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a),'[]') acl,
   has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
   has_function_privilege('service_role',p.oid,'EXECUTE') service
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_roles r on r.oid=p.proowner
   where n.nspname||'.'||p.proname=any($1::text[]) order by identity,args`,[expectedTeam.map(x=>x.identity)])).rows;
  assert.equal(rows.length,19);
  const raw='public.work_board_validate_column_type';
  for(const row of rows){
   const expected=expectedTeam.find(x=>x.identity===row.identity&&x.args===row.args);assert.ok(expected,row.identity);
   if(afterAcl&&row.identity===raw){
    assert.deepEqual(row,{...expected,anon:false,authenticated:false,acl:[['postgres','postgres','EXECUTE',false],['postgres','service_role','EXECUTE',false]]});
   }else assert.deepEqual(row,expected,row.identity);
  }
 }
 await verifyTeamCatalog();

 const helperIdentity='public.work_board_validate_column_type(uuid,uuid,jsonb)';
 const wrapperIdentity='public.work_board_validate_column_value(uuid,uuid,jsonb)';
 const getRaw=async()=>first(`select md5(pg_get_functiondef(p.oid)) definition,md5(p.prosrc) body,
  p.proacl::text acl,has_function_privilege('anon',p.oid,'EXECUTE') anon,
  has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
  has_function_privilege('postgres',p.oid,'EXECUTE') owner,has_function_privilege('service_role',p.oid,'EXECUTE') service
  from pg_proc p where p.oid=$1::regprocedure`,[helperIdentity]);
 const priorRaw=await getRaw();
 assert.equal(priorRaw.definition,'2549a671a6e2780f633064ad058b4b75');
 assert.equal(priorRaw.body,'3024971c9dbea2787a5afe4a4633650f');
 assert.equal(priorRaw.anon,true);assert.equal(priorRaw.authenticated,true);assert.equal(priorRaw.owner,true);assert.equal(priorRaw.service,true);
 assert.deepEqual(await first("select pg_has_role('anon','service_role','MEMBER') anon_member,pg_has_role('anon','service_role','USAGE') anon_usage,pg_has_role('authenticated','service_role','MEMBER') auth_member,pg_has_role('authenticated','service_role','USAGE') auth_usage,pg_has_role('service_role','postgres','USAGE') service_inherits_postgres"),{anon_member:false,anon_usage:false,auth_member:false,auth_usage:false,service_inherits_postgres:false});
 const wrapper=await first("select pg_get_functiondef(p.oid) definition,p.proacl::text acl,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated from pg_proc p where p.oid=$1::regprocedure",[wrapperIdentity]);
 assert.equal(wrapper.authenticated,false);
 const catalogSnapshot=async()=> (await sql(`select n.nspname||'.'||p.proname identity,pg_get_function_identity_arguments(p.oid) args,md5(pg_get_functiondef(p.oid)) definition,p.proacl::text acl
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','private','wm_internal') and p.oid<>$1::regprocedure order by identity,args`,[helperIdentity])).rows;
 const callers=await sql("select n.nspname||'.'||p.proname identity from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','private','wm_internal') and strpos(p.prosrc,'work_board_validate_column_type(')>0");
 assert.deepEqual(callers.rows,[{identity:'public.work_board_validate_column_value'}]);
 const beforeAcl=await aclSnapshot(),beforeCatalog=await catalogSnapshot(),beforeBodies=await unchangedBodies();
 const owner=await actor('validator-owner',{role:'admin'}),viewer=await actor('validator-viewer',{role:'viewer'}),editor=await actor('validator-editor',{role:'employee'}),foreign=await actor('validator-foreign',{member:false}),revoked=await actor('validator-revoked',{role:'employee'});
 const configByType={
  text:{},long_text:{},number:{},checkbox:{},status:{labels:[{id:'fixture_ok',name:'Fixture OK',color:'#00c875',active:true}]},
  date:{},url:{},email:{},timeline:{},people:{},dropdown:{options:[{id:'fixture_choice',label:'Fixture choice',color:'#00c875'}]},files:{},doc:{},connect:{},formula:{formula:'1+1',refs:{}}
 };
 const entries=Object.entries(configByType),requestId=randomUUID(),boardName='Disposable Validator '+randomUUID();
 const definitions=entries.map(([data_type,config])=>({name:'Synthetic '+data_type,data_type,config}));
 const scope={p_workspace_id:ws,p_request_id:requestId};
 const board=expect(await rpc(owner,'wm_spreadsheet_board_create_once',{...scope,p_folder_id:null,p_name:boardName,p_description:'Disposable validator ACL check',p_primary_label:'Item',p_columns:definitions,p_source_digest:sha(Buffer.from(boardName))}));
 scope.p_board_id=board;
 await sql("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'viewer',$5),($1,$3,'editor',$5),($1,$4,'editor',$5) on conflict(board_id,user_id) do update set role=excluded.role",[board,viewer.id,revoked.id,editor.id,owner.id]);
 const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
 const columns=(await sql("select id,data_type,name,system_key from public.work_board_columns where board_id=$1 and name like 'Synthetic %' order by data_type",[board])).rows;
 assert.equal(columns.length,15);assert.ok(columns.every(c=>c.system_key===null));
 const byType=Object.fromEntries(columns.map(c=>[c.data_type,c]));
 const revision=async()=> (await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev;
 const payload=(contract,title,values={})=>({contract,mappings:[{source:'Item',action:'item'},...Object.keys(values).map(t=>({source:t,action:'existing',columnId:byType[t].id}))],rows:[{title,values}],newColumns:[],group:{action:'existing',groupId:group},matches:{behavior:'add-new',scope:'board'}});
 const batch=async(contract,title,values={})=>{
  const args={...scope,p_expected_updated_at:await revision(),p_payload:payload(contract,title,values)};
  const result=expect(await rpc(owner,'wm_spreadsheet_board_batch_once',args));
  assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_board_batch_once',args)),result);
  const {rows}=await sql('select id from public.work_board_items where board_id=$1 and title=$2',[board,title]);assert.equal(rows.length,1);
  return rows[0].id;
 };
 const originalItem=await batch('m143-v1','Baseline native cell row');
 const state=async()=>first(`select
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_boards x) boards,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_items x) items,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_columns x) columns,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by item_id,column_id)::text,'[]')) from public.work_board_item_values x) cells,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_events x) events,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id,batch_key)::text,'[]')) from private.wm_spreadsheet_board_batches x) receipts,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from private.wm_board_docs_v1 x) docs,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from private.wm_board_connections_v1 x) connections,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by connection_id,item_a,item_b)::text,'[]')) from private.wm_board_connected_items_v1 x) linked,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from storage.objects x) storage`);
 const tryEditor=async(item,value,useCAS)=>{
  const prev=(await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,byType.text.id]))?.value??null;
  const change=await rpc(editor,useCAS?'wm_set_board_cell_if_current':'wm_set_board_cell',{p_item_id:item,p_column_id:byType.text.id,p_value:value,...(useCAS?{p_expected_value:prev}:{})});
  assert.equal(expect(change,204),null);
  assert.equal((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,byType.text.id])).value,value.trim());
 };
 const denyEditor=async(item,actor)=>{
  for(const useCAS of [false,true]){
   const denied=await rpc(actor,useCAS?'wm_set_board_cell_if_current':'wm_set_board_cell',{p_item_id:item,p_column_id:byType.text.id,p_value:'Unauthorized fixture',...(useCAS?{p_expected_value:(await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,byType.text.id]))?.value??null}:{})});
   assert.ok([401,403,404].includes(denied.status),JSON.stringify({status:denied.status,code:denied.body?.code}));
  }
 };
 const rawBody={p_board_id:board,p_column_id:byType.text.id,p_value:123};
 const assertLeak=async(person)=>{
  const r=await rpc(person,'work_board_validate_column_type',rawBody);
  assert.equal(r.status,400);assert.equal(r.body?.code,'P0001');assert.match(r.body?.message||'',/Synthetic text/);
 };
 const beforeDirectBaseline=await state();await assertLeak(null);await assertLeak(foreign);assert.deepEqual(await state(),beforeDirectBaseline,'Baseline direct raw calls wrote business records');
 const staleSession=JSON.parse(Buffer.from(revoked.token.split('.')[1],'base64url')).session_id;
 assert.match(staleSession,/^[a-f0-9-]{36}$/);
 expect(await request('/auth/v1/logout?scope=global',{token:revoked.token,method:'POST'}),[200,204]);
 assert.equal(Number((await first('select count(*) n from auth.sessions where id=$1',[staleSession])).n),0);
 // An expired/removed session may still reach PostgREST on an unexpired token;
 // baseline leak is required only if GoTrue's request hooks permit that call.
 const oldTokenBaseline=await rpc(revoked,'work_board_validate_column_type',rawBody);
 if(oldTokenBaseline.status===400)assert.match(oldTokenBaseline.body?.message||'',/Synthetic text/);
 else assert.ok([401,403,404].includes(oldTokenBaseline.status));
 const signedRaw=await rpc(owner,'work_board_validate_column_type',{...rawBody,p_value:'  native text  '});
 assert.equal(expect(signedRaw),'native text');
 const serviceRaw=()=>request('/rest/v1/rpc/work_board_validate_column_type',{token:service,key:service,body:{...rawBody,p_value:'  service text  '}});
 assert.equal(expect(await serviceRaw()),'service text');
 assert.equal(expect(await rpc(editor,'work_board_validate_column_type',{...rawBody,p_value:'  ordinary editor  '})),'ordinary editor');
 async function uploadBytes(item){
  const bytes=Buffer.from('Synthetic validator receipt bytes.\n'),id=randomUUID(),path=board+'/'+item+'/file-'+byType.files.id+'-'+id;
  expect(await request('/storage/v1/object/work-board-files/'+path,{token:owner.token,body:bytes,headers:{'content-type':'text/plain','x-upsert':'false'}}),[200,201]);
  const downloaded=expect(await request('/storage/v1/object/authenticated/work-board-files/'+path,{token:owner.token,raw:true}));assert.deepEqual(downloaded,bytes);
  return [{id,path,name:'validator-fixture.txt',mime:'text/plain',size:bytes.length,uploaded_at:new Date().toISOString(),uploaded_by:owner.id}];
 }
 const scalarValues={text:'  native text  ',long_text:'native long',number:12.25,checkbox:true,status:'fixture_ok',date:'2026-12-31',
  url:'https://example.invalid/proof',email:'  TEST@EXAMPLE.INVALID  ',timeline:{start:'2026-12-30',end:'2027-01-02'},people:[owner.id],dropdown:['fixture_choice']};
 const expectedScalar={...scalarValues,text:'native text',email:'test@example.invalid'};
 const write=async(item,type,value,useCAS)=>{
  const r=await rpc(owner,useCAS?'wm_set_board_cell_if_current':'wm_set_board_cell',
    {p_item_id:item,p_column_id:byType[type].id,p_value:value,...(useCAS?{p_expected_value:(await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,byType[type].id]))?.value??null}:{})});
  expect(r,[200,204]);
  return (await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,byType[type].id]))?.value;
 };
 async function allTypes(item,useCAS){
  for(const [type,value] of Object.entries(scalarValues))assert.deepEqual(await write(item,type,value,useCAS),expectedScalar[type],type);
  const uploaded=await uploadBytes(item),saved=await write(item,'files',uploaded,useCAS);
  assert.equal(saved.length,1);
  assert.equal(saved[0].id,uploaded[0].id);assert.equal(saved[0].path,uploaded[0].path);
  assert.equal(saved[0].size,uploaded[0].size);assert.equal(saved[0].uploaded_by,owner.id);
  assert.equal(Date.parse(saved[0].uploaded_at),Date.parse(uploaded[0].uploaded_at));
  const file=expect(await request('/storage/v1/object/authenticated/work-board-files/'+saved[0].path,{token:owner.token,raw:true}));
  assert.deepEqual(file,Buffer.from('Synthetic validator receipt bytes.\n'));
  return {types:12,filesByteExact:true,canonicalValues:true};
 }

 const otherRequest=randomUUID(),otherName='Disposable Reciprocal '+randomUUID();
 const otherBoard=expect(await rpc(owner,'wm_spreadsheet_board_create_once',{p_request_id:otherRequest,p_workspace_id:ws,p_folder_id:null,p_name:otherName,p_description:'Disposable connect target',p_primary_label:'Item',p_columns:[{name:'Target text',data_type:'text',config:{}}],p_source_digest:sha(Buffer.from(otherName))}));
 const otherGroup=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[otherBoard])).id;
 const otherRev=(await first('select updated_at::text rev from public.work_boards where id=$1',[otherBoard])).rev;
 const otherPayload={contract:'m143-v1',mappings:[{source:'Item',action:'item'}],rows:[{title:'Synthetic reciprocal row',values:{}}],newColumns:[],group:{action:'existing',groupId:otherGroup},matches:{behavior:'add-new',scope:'board'}};
 expect(await rpc(owner,'wm_spreadsheet_board_batch_once',{p_request_id:otherRequest,p_workspace_id:ws,p_board_id:otherBoard,p_expected_updated_at:otherRev,p_payload:otherPayload}));
 const otherItem=(await first("select id from public.work_board_items where board_id=$1 and title='Synthetic reciprocal row'",[otherBoard])).id;
 const linkSetup=async()=>{
  const response=expect(await rpc(owner,'wm_board_connect_setup_v1',{p_board_id:board,p_column_id:byType.connect.id,p_board_ids:[otherBoard]}));
  assert.ok(response.columns.some(c=>c.columnId===byType.connect.id&&c.boardId===otherBoard));
  assert.equal(Number((await first('select count(*) n from private.wm_board_connections_v1 where board_a=$1 and column_a=$2 and board_b=$3',[board,byType.connect.id,otherBoard])).n),1);
 };
 const expectFormula=async()=>{
  const config=(await first('select config from public.work_board_columns where id=$1',[byType.formula.id])).config;
  assert.equal(config.formula,'1+1');assert.deepEqual(config.refs,{});
 };
 const docRead=(actor,item)=>rpc(actor,'wm_board_doc_read_v1',{p_board_id:board,p_item_id:item,p_column_id:byType.doc.id});
 async function remainingTypes(item){
  const content={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Synthetic exact Doc'}]}]},docId=randomUUID();
  const args={p_board_id:board,p_item_id:item,p_column_id:byType.doc.id,p_doc_id:docId,p_revision:0,p_title:'Exact Doc title',p_content:content,p_images:{}};
  const saved=expect(await rpc(owner,'wm_board_doc_save_v1',args));assert.equal(saved.docId,docId);assert.equal(saved.revision,1);
  assert.deepEqual(expect(await rpc(owner,'wm_board_doc_save_v1',args)),saved);
  const read=expect(await docRead(owner,item));assert.equal(read.doc.id,docId);assert.deepEqual(read.doc.content,content);assert.equal(read.doc.title,args.p_title);
  for(const actor of [null,foreign,revoked]){
   const no=await docRead(actor,item);assert.ok([401,403,404].includes(no.status));
  }
  const seen=expect(await docRead(viewer,item));assert.equal(seen.canEdit,false);assert.deepEqual(seen.doc.content,content);
  const viewerSave=await rpc(viewer,'wm_board_doc_save_v1',{...args,p_revision:1,p_title:'Forbidden'});
  assert.ok([401,403,404].includes(viewerSave.status));
  await linkSetup();
  const candidates=expect(await rpc(owner,'wm_board_connect_items_v1',{p_board_id:board,p_column_id:byType.connect.id,p_query:'Synthetic reciprocal row'}));
  assert.ok(candidates.items.some(i=>i.id===otherItem&&i.boardId===otherBoard));
  const links=expect(await rpc(owner,'wm_board_connect_set_v1',{p_board_id:board,p_item_id:item,p_column_id:byType.connect.id,p_item_ids:[otherItem]}));
  assert.ok(links.links.some(l=>l[0]===byType.connect.id&&l[1]===item&&l[2]===otherItem&&l[3]===otherBoard&&l[4]==='Synthetic reciprocal row'));
  const reciprocal=expect(await rpc(owner,'wm_board_connect_read_v1',{p_board_id:otherBoard}));
  assert.ok(reciprocal.links.some(l=>l[1]===otherItem&&l[2]===item&&l[3]===board));
  assert.equal(Number((await first('select count(*) n from private.wm_board_connected_items_v1 where item_a=$1 and item_b=$2',[item,otherItem])).n),1);
  await expectFormula();
  for(const type of ['connect','formula']){
   const no=await rpc(owner,'wm_set_board_cell',{p_item_id:item,p_column_id:byType[type].id,p_value:1});
   assert.equal(no.status,400);assert.equal(no.body?.code,'P0001');assert.match(no.body?.message||'',/not filled in by hand/);
  }
  return {doc:true,docExact:true,docIdempotent:true,connectReciprocal:true,formulaConfigOnly:true,manualWritesDenied:true};
 }

 const baseline={...await allTypes(originalItem,false),...await remainingTypes(originalItem),types:15};
 await tryEditor(originalItem,'  ordinary editor baseline native  ',false);
 await tryEditor(originalItem,'  ordinary editor baseline CAS  ',true);
 const beforeDeniedBaseline=await state();for(const person of [null,viewer,foreign,revoked])await denyEditor(originalItem,person);assert.deepEqual(await state(),beforeDeniedBaseline,'Baseline unauthorized ordinary writes changed records');
 // Cover existing import APIs on both sides; only use already-supported types.
 async function directImport(contract,title){
  const result=expect(await rpc(owner,contract==='m143-v1'?'wm_import_board_wizard_atomic':'wm_import_board_wizard_extended_atomic',
    {p_board_id:board,p_expected_updated_at:await revision(),p_payload:payload(contract,title,{text:'import exact',number:17.25})}));
  assert.equal(Number(result.created),1);
  const {rows}=await sql('select i.id,c.data_type,v.value from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id join public.work_board_columns c on c.id=v.column_id where i.board_id=$1 and i.title=$2 and c.id=any($3::uuid[]) order by c.data_type',[board,title,[byType.text.id,byType.number.id]]);
  assert.deepEqual(rows.map(({data_type,value})=>[data_type,value]),[['number',17.25],['text','import exact']]);
 }
 await directImport('m143-v1','Baseline direct v1');
 await directImport('m143-v2','Baseline direct v2');
 const baselineV2=await batch('m143-v2','Baseline batch v2',{text:'import exact',number:17.25});
 assert.equal((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[baselineV2,byType.text.id])).value,'import exact');
 const candidate=await readFile(resolve(dir,'board-type-validator-acl.sql'));assert.equal(sha(candidate),'b48b394de846f2c62e9ada6a724457a7d71ef43f999b01577dfb1100816ede65');
 const beforeMigrationRows=await state();await sql(candidate.toString('utf8'));await sql("notify pgrst,'reload schema'");assert.deepEqual(await state(),beforeMigrationRows,'ACL-only candidate changed business records');
 const afterRaw=await getRaw();assert.deepEqual({...afterRaw,acl:priorRaw.acl,anon:priorRaw.anon,authenticated:priorRaw.authenticated},priorRaw);assert.equal(afterRaw.anon,false);assert.equal(afterRaw.authenticated,false);assert.equal(afterRaw.service,true);
 // The exact only ACL difference is raw helper, not other functions/policies.
 const afterAcl=await aclSnapshot();const trimRaw=a=>({...a,routines:a.routines.filter(r=>!r.identity.startsWith('public.work_board_validate_column_type('))});
 assert.deepEqual(trimRaw(afterAcl),trimRaw(beforeAcl));assert.deepEqual(await catalogSnapshot(),beforeCatalog);assert.deepEqual(await unchangedBodies(),beforeBodies);await verifyTeamCatalog(true);
 async function rejectDirect(person){const r=await rpc(person,'work_board_validate_column_type',rawBody);assert.ok([401,403,404].includes(r.status),JSON.stringify({status:r.status,code:r.body?.code}));assert.doesNotMatch(r.body?.message||'',/Synthetic text/);}
 // Wait for schema reload only if it is returning stale metadata; never retry writes.
 let cacheReload=false;
 for(let attempt=0;attempt<20;attempt++){const r=await rpc(null,'work_board_validate_column_type',rawBody);if([401,403,404].includes(r.status)){cacheReload=true;break;}await new Promise(r=>setTimeout(r,250));}
 assert.ok(cacheReload,'PostgREST schema reload did not remove raw helper');
 const beforeDeniedRaw=await state();for(const person of [null,owner,editor,viewer,foreign,revoked])await rejectDirect(person);assert.deepEqual(await state(),beforeDeniedRaw,'Direct denial changed records');
 assert.equal(expect(await serviceRaw()),'service text');
 const candidateItem=await batch('m143-v2','Candidate native cell row');
 const after={...await allTypes(candidateItem,true),...await remainingTypes(candidateItem),types:15};
 assert.deepEqual(after,baseline);
 await tryEditor(candidateItem,'  ordinary editor candidate native  ',false);
 await tryEditor(candidateItem,'  ordinary editor candidate CAS  ',true);
 const deniedCellState=await state();for(const person of [null,viewer,foreign,revoked])await denyEditor(candidateItem,person);assert.deepEqual(await state(),deniedCellState,'Candidate unauthorized ordinary writes changed records');
 await directImport('m143-v1','Candidate direct v1');
 await directImport('m143-v2','Candidate direct v2');
 const batchV1=await batch('m143-v1','Candidate batch v1',{text:'import exact',number:17.25});
 assert.equal((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[batchV1,byType.text.id])).value,'import exact');
 const deniedImportState=await state();
 for(const person of [null,viewer,foreign,revoked]){
  const denied=await rpc(person,'wm_import_board_wizard_extended_atomic',{p_board_id:board,p_expected_updated_at:await revision(),p_payload:payload('m143-v2','Denied import',{text:'no'})});
  assert.ok([401,403,404].includes(denied.status),JSON.stringify({status:denied.status,code:denied.body?.code}));
 }
 assert.equal(Number((await first("select count(*) n from public.work_board_items where board_id=$1 and title='Denied import'",[board])).n),0);
 assert.deepEqual(await state(),deniedImportState,'Unauthorized import changed records');
 const beforeReapply=await state();await sql(candidate.toString('utf8'));assert.deepEqual(await getRaw(),afterRaw);assert.deepEqual(await state(),beforeReapply,'Idempotent ACL reapply changed records');
 const rollback=await readFile(resolve(dir,'board-type-validator-rollback.sql'));assert.equal(sha(rollback),'4c1bd024493a126ff85abecf8d9e2e0a4b50927be8f2d63e9eb6ead570539a94');
 const beforeRollbackRows=await state();await sql(rollback.toString('utf8'));const reset=await getRaw();assert.deepEqual(await state(),beforeRollbackRows,'ACL rollback changed records');assert.equal(reset.definition,priorRaw.definition);assert.equal(reset.anon,true);assert.equal(reset.authenticated,true);assert.equal(reset.service,true);assert.doesNotMatch(reset.acl,/service_role/);
 assert.deepEqual(await catalogSnapshot(),beforeCatalog);assert.deepEqual(await unchangedBodies(),beforeBodies);
 await verifyBoardStorageDependencyCatalog();
 await sql("notify pgrst,'reload schema'");
 let restored=false;
 for(let attempt=0;attempt<20;attempt++){
  const r=await rpc(null,'work_board_validate_column_type',rawBody);
  if(r.status===400&&r.body?.code==='P0001'){assert.match(r.body?.message||'',/Synthetic text/);restored=true;break;}
  assert.ok([401,403,404].includes(r.status),'Unexpected rollback raw response');await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(restored,'Rollback effective PUBLIC RPC behavior not restored');
 assert.equal(expect(await serviceRaw()),'service text');
 assert.equal(expect(await rpc(editor,'work_board_validate_column_type',{...rawBody,p_value:'  ordinary editor  '})),'ordinary editor');
 assert.deepEqual(await state(),beforeRollbackRows,'Read-only rollback raw checks changed records');
 console.log('CP_CRM_REPO_AUDIT_01B_GENUINE_SIGNED_PASS '+JSON.stringify({baseline,candidate:after,rawDirectDenials:6,ordinaryEditorNativeAndCASBothArms:true,unauthorizedNoWrites:true,rollbackRpcEffectiveParity:true,ownerSignedImportV1V2:true,spreadsheetReplay:true,revokedGoTrueSession:true,catalogUnchanged:true,rollbackEffectiveGrant:true,serviceRoleEffectiveParity:true,teamCatalog19:true}));

}finally{await contend.end();await db.end();}
