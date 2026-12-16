// Local disposable test helper. No external DB URL, linked commands, or production credentials.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export async function runR142Concurrency(container, record) {
 if (container !== 'supabase_db_cp-tt-crm-02a8-replay') throw new Error('Unexpected container');
 const args=['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'];
 const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
 const q=x=>"'"+String(x).replaceAll("'","''")+"'";
 const sql=(input)=>{
  const r=spawnSync('docker',args,{input,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024,shell:false});
  if(r.error||r.status!==0)throw new Error('Local SQL failed: '+(r.error||r.stderr||r.status));
  return r.stdout.trim();
 };
 const json=(query)=>JSON.parse(sql(query+';\n'));
 const w='00000000-0000-4000-8000-000000000001',actor='10000000-0000-4000-8000-000000000001';
 const [b,d,g,keep,dg,i,c,dc,s1,s2]=Array.from({length:10},()=>randomUUID());
 const auth=(sid)=>`SELECT set_config('request.jwt.claims',jsonb_build_object('sub',${q(actor)},'role','authenticated','session_id',${q(sid)})::text,true);\nSELECT set_config('request.jwt.claim.sub',${q(actor)},true);\nSET LOCAL ROLE authenticated;\n`;
 const begin=`BEGIN ISOLATION LEVEL READ COMMITTED;\nSET LOCAL statement_timeout='35s'; SET LOCAL lock_timeout='25s'; SET LOCAL idle_in_transaction_session_timeout='45s';\n`;
 // Commit synthetic rows solely because independent sessions cannot see uncommitted fixtures.
 sql(`${begin}
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(${q(s1)},${q(actor)},now(),now(),now()+interval '1 day'),(${q(s2)},${q(actor)},now(),now(),now()+interval '1 day');
 UPDATE private.ws01_lifecycle_flags SET selection_enabled=true WHERE id IS TRUE;
 INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id) VALUES(${q(s1)},${q(actor)},${q(w)}),(${q(s2)},${q(actor)},${q(w)});
 INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by) VALUES(${q(b)},${q(w)},'Disposable R142-V8 source','Synthetic local concurrency fixture',${q(actor)},${q(actor)}),(${q(d)},${q(w)},'Disposable R142-V8 destination','Synthetic local concurrency fixture',${q(actor)},${q(actor)});
 INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(${q(b)},${q(actor)},'owner',${q(actor)}),(${q(d)},${q(actor)},'owner',${q(actor)}) ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role;
 INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) VALUES(${q(g)},${q(b)},'Concurrency group',0,'#5b7cfa'),(${q(keep)},${q(b)},'Keep group',1,'#5b7cfa'),(${q(dg)},${q(d)},'Destination group',0,'#5b7cfa');
 INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,position,created_by,updated_by) VALUES(${q(c)},${q(b)},'v8_value','Value','text',0,${q(actor)},${q(actor)}),(${q(dc)},${q(d)},'v8_value','Value','text',0,${q(actor)},${q(actor)});
 INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(${q(i)},${q(b)},${q(g)},'Concurrency parent',${q(actor)},${q(actor)});
 INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES(${q(i)},${q(c)},to_jsonb('Concurrency cell'::text),${q(actor)});
 ${auth(s1)}
 SELECT public.wm_board_subitems_mutate_v1(${q(b)},${q(i)},'create',NULL,NULL,'{"title":"Original child"}'::jsonb);
 COMMIT;\n`);
 const child=json(`SELECT to_jsonb(s) FROM private.wm_board_subitems_v1 s WHERE parent_id=${q(i)}`);
 assert(child.parent_id===i,'Child fixture missing');
 const childId=child.id;
 const groupRev=()=>sql(`SELECT updated_at::text FROM public.work_board_groups WHERE id=${q(g)};\n`);
 const childRev=()=>sql(`SELECT updated_at::text FROM private.wm_board_subitems_v1 WHERE id=${q(childId)};\n`);
 const groupOp=(rev,action,dest='NULL')=>`public.wm_group_operation_v1(${q(b)},${q(g)},${q(rev)}::timestamptz,${q(action)},${dest})`;
 const subOp=(rev,title)=>`public.wm_board_subitems_mutate_v1(${q(b)},${q(i)},'update',${q(childId)},${q(rev)}::timestamptz,${q(JSON.stringify({title}))}::jsonb)`;
 const launch=()=>{
  const p=spawn('docker',args,{shell:false,stdio:['pipe','pipe','pipe']});
  const state={p,out:'',err:'',closed:false,code:null,error:null};
  p.stdout.setEncoding('utf8');p.stderr.setEncoding('utf8');
  p.stdout.on('data',s=>state.out+=s);p.stderr.on('data',s=>state.err+=s);
  p.stdin.on('error',e=>{state.error=e;});p.on('error',e=>{state.error=e;});
  state.done=new Promise(resolve=>p.on('close',code=>{state.closed=true;state.code=code;resolve();}));
  return state;
 };
 const send=(s,text,end=false)=>{assert(!s.closed&&!s.error,'Session unavailable: '+s.err);if(end)s.p.stdin.end(text);else s.p.stdin.write(text);};
 const waitFor=async(fn,states,label)=>{
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){for(const s of states)assert(!s.closed&&!s.error,label+': session exited '+s.err);const result=fn();if(result)return result;await delay(150);}
  throw new Error('Timed out: '+label);
 };
 const finish=async(s)=>{
  const deadline=Date.now()+35000;
  while(!s.closed&&Date.now()<deadline)await delay(100);
  assert(s.closed&&s.code===0&&!s.error,'Session failed: '+s.err+' '+s.out);
 };
 const race=async(name,aCall,bCall,expected)=>{
  const tag='r142v8_'+name,an=tag+'_a',bn=tag+'_b';
  const A=launch();let B;
  try {
   send(A,`SET application_name=${q(an)};\n${begin}${auth(s1)}SELECT ${aCall};\nSELECT 'R142_A_READY';\n`);
   const apid=await waitFor(()=>sql(`SELECT pid FROM pg_stat_activity WHERE application_name=${q(an)} AND state='idle in transaction' AND query LIKE '%R142_A_READY%';\n`),[A],'A completed RPC and holds transaction');
   B=launch();
   send(B,`SET application_name=${q(bn)};\n${begin}${auth(s2)}DO $race$ BEGIN\n PERFORM ${bCall};\n RAISE EXCEPTION 'Concurrent losing RPC unexpectedly succeeded';\n EXCEPTION WHEN SQLSTATE '${expected}' THEN NULL; END $race$;\nSELECT 'R142_B_EXPECTED_${expected}';\nCOMMIT;\n`,true);
   const blocked=await waitFor(()=>sql(`SELECT pid FROM pg_stat_activity WHERE application_name=${q(bn)} AND wait_event_type='Lock' AND ${Number(apid)}=ANY(pg_blocking_pids(pid));\n`),[A,B],'B actually blocked by A');
   assert(Number(blocked)!==Number(apid),'Expected independent backend sessions');
   send(A,"COMMIT;\nSELECT 'R142_A_COMMITTED';\n",true);
   await Promise.all([finish(A),finish(B)]);
   assert(A.out.split(/\r?\n/).includes('R142_A_COMMITTED')&&B.out.split(/\r?\n/).includes('R142_B_EXPECTED_'+expected),'Missing commit/rejection markers');
   const result={name,blocking_observed:true,session_a_pid:Number(apid),session_b_pid:Number(blocked),expected_loser_sqlstate:expected,loser_rejected:true};
   console.log(JSON.stringify(result));return result;
  } finally {
   // Uncommitted SQL rolls back on disconnect; stack removal is the outer safety net.
   for(const s of [A,B].filter(Boolean))if(!s.closed){s.p.stdin.destroy();s.p.kill();}
  }
 };
 const count=()=>json(`SELECT jsonb_build_object('groups',(SELECT count(*) FROM public.work_board_groups WHERE board_id=${q(b)}),'items',(SELECT count(*) FROM public.work_board_items WHERE board_id=${q(b)}),'children',(SELECT count(*) FROM private.wm_board_subitems_v1 s JOIN public.work_board_items x ON x.id=s.parent_id WHERE x.board_id=${q(b)}))`);
 let before=count();let rev=groupRev();
 let r=await race('duplicate',groupOp(rev,'items'),groupOp(rev,'items'),'40001');
 let after=count();assert(after.groups===before.groups+1&&after.items===before.items+1&&after.children===before.children+1,'Duplicate race created wrong number of records');
 r.state_verified=true;record(r);
 rev=childRev();r=await race('subitem',subOp(rev,'Winner child'),subOp(rev,'Losing child'),'40001');
 assert(sql(`SELECT title FROM private.wm_board_subitems_v1 WHERE id=${q(childId)};\n`)==='Winner child','Lost update or wrong child identity');r.state_verified=true;record(r);
 const moveRev=groupRev(),editRev=childRev();
 r=await race('move_edit',groupOp(moveRev,'move',q(d)),subOp(editRev,'Wrong board edit'),'42501');
 const moved=json(`SELECT jsonb_build_object('group_board',(SELECT board_id FROM public.work_board_groups WHERE id=${q(g)}),'item_board',(SELECT board_id FROM public.work_board_items WHERE id=${q(i)}),'child_title',(SELECT title FROM private.wm_board_subitems_v1 WHERE id=${q(childId)} AND parent_id=${q(i)}),'new_cell',(SELECT value FROM public.work_board_item_values WHERE item_id=${q(i)} AND column_id=${q(dc)}),'old_cells',(SELECT count(*) FROM public.work_board_item_values WHERE item_id=${q(i)} AND column_id=${q(c)}))`);
 assert(moved.group_board===d&&moved.item_board===d&&moved.child_title==='Winner child'&&moved.new_cell==='Concurrency cell'&&moved.old_cells===0,'Move race integrity mismatch');r.state_verified=true;record(r);
 return {passed:true,races:3,fixture_rows_committed_only_in_disposable_stack:true};
}
