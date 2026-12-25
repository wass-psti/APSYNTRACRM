import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderHandoverRoleManager28,handoverManageable28,HANDOVER_ROLES28,HANDOVER_REMOVED_ROLE28,renderShiftHandover01,shiftState01} from '../fueltrans/roles01.js';
import {validateDocumentFile,documentMime,renderStationDetail,DECAL_PTU_KINDS,WORD_TYPES} from '../fueltrans/station-manager01.js';

const id=n=>`a0000000-0000-4000-8000-00000000000${n}`;
const m=(n,name,role,extra={})=>({userId:id(n),name,email:null,avatarPath:null,role,enabled:role!==null,status:role?'active':null,clientManaged:false,protected:false,updatedAt:role?'2026-12-20T00:00:00Z':null,...extra});
const roster={canManage:true,members:[
 m(1,'Benjie R. Go','global_l1_support'),m(2,'Raymund Roy M. Perez','local_l2_support'),m(3,'Brendaline Señagan','call_center_specialist'),
 m(4,'Lex Mariun Señagan','admin',{protected:true}),m(5,'New Hire',null),m(6,'Unioil User','unioil',{clientManaged:true}),m(7,'Lucky Ampalayohan','admin')]};

test('Shift Handover manager adds, reassigns and removes L1 / L2 / Call Center; System Admins stay listed',()=>{
 assert.deepEqual(HANDOVER_ROLES28.map(r=>r[0]),['global_l1_support','local_l2_support','call_center_specialist']);
 assert.equal(HANDOVER_REMOVED_ROLE28,'fueltrans','removal keeps FuelTrans access');
 const html=renderHandoverRoleManager28(roster,id(7));
 assert.match(html,/Changes apply immediately/);
 assert.match(html,/value="a0000000-0000-4000-8000-000000000005">New Hire — not in FuelTrans/,'members not yet in FuelTrans can be assigned');
 assert.match(html,/data-hrm-reassign="a0000000-0000-4000-8000-000000000002"/);
 assert.match(html,/data-hrm-remove="a0000000-0000-4000-8000-000000000003"/);
 assert.match(html,/System Admins \(always shown\)[\s\S]*Lex Mariun Señagan[\s\S]*Lucky Ampalayohan/);
 assert.ok(!html.includes(`value="${id(6)}"`),'client accounts are not offered');
 assert.ok(!html.includes(`value="${id(4)}"`),'protected admins are not offered');
 assert.equal(handoverManageable28(roster.members[6],id(7)),false,'admins cannot change themselves or other admins here');
 assert.equal(renderHandoverRoleManager28({...roster,canManage:false},id(7)),'');
 const page=renderShiftHandover01({roster,attendance:null,shift:shiftState01(new Date('2026-12-24T03:00:00Z')),flaggedCount:0,flaggedHtml:'',queueHref:'#/q'});
 assert.match(page,/data-handover-manage/);
 assert.doesNotMatch(renderShiftHandover01({roster:{...roster,canManage:false},attendance:null,shift:shiftState01(new Date('2026-12-24T03:00:00Z')),flaggedCount:0,flaggedHtml:'',queueHref:'#/q'}),/data-handover-manage/);
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.match(app,/callRoleRpc\('fueltrans_role_assign_v1',\{p_workspace_id:ws,p_target_user_id:member\.userId,p_role:role,p_expected_updated_at:member\.updatedAt\}\)/);
 assert.match(app,/await go\(route,\{preserveNotice:true\}\)/,'handover re-renders at once after a change');
 assert.match(app,/void syncOwnRole28\(\)/,'the affected person sees the new role without reloading');
});

test('Decals & PTU accept PDF, Word or a Canva link per station',()=>{
 assert.deepEqual(DECAL_PTU_KINDS,['decal','ptu']);
 const file=(name,type,size=1000)=>({name,type,size});
 assert.equal(validateDocumentFile(file('decal.docx',''),'decal'),'');
 assert.equal(documentMime(file('decal.docx',''),'decal'),WORD_TYPES[1]);
 assert.equal(validateDocumentFile(file('ptu.pdf','application/pdf'),'ptu'),'');
 assert.match(validateDocumentFile(file('x.docx',WORD_TYPES[1]),'permit'),/Only PDF/,'Word stays limited to Decal and PTU');
 assert.match(validateDocumentFile(file('big.pdf','application/pdf',2e6),'ptu'),/1\.5 MB/);
 const station={id:'b0000000-0000-4000-8000-000000000001',network:'UNIOIL',siteId:'2092',name:'San Pablo',anydeskPos:'',anydeskBos:'',hasPassword:false,deployment:{},hasPtu:false,revision:1,
  documents:[{id:'c0000000-0000-4000-8000-000000000001',kind:'decal',name:'Decal layout',mime:null,sizeBytes:null,isLink:true},{id:'c0000000-0000-4000-8000-000000000002',kind:'ptu',name:'PTU.pdf',mime:'application/pdf',sizeBytes:204800,isLink:false}]};
 const registry={stations:[station],variables:[{key:'pos',label:'POS',fields:[]}],canEdit:true};
 const h=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
 const view=renderStationDetail(registry,{id:station.id,tab:'decals',editing:null},{h});
 assert.match(view,/Decals &amp; PTU/);assert.match(view,/Decal \(1\)/);assert.match(view,/PTU \(Permit To Use\) \(1\)/);
 assert.match(view,/data-part="decals"/);assert.doesNotMatch(view,/data-sm-upload/);
 const editing=renderStationDetail(registry,{id:station.id,tab:'decals',editing:'decals'},{h});
 assert.match(editing,/data-sm-upload="decal"/);assert.match(editing,/data-sm-upload="ptu"/);
 assert.match(editing,/paste a Canva, Google Drive or PDF link/);assert.match(editing,/\.docx/);
 assert.match(editing,/data-sm="doc-remove"/);
 const sql=readFileSync('supabase/migrations/20261225040000_cp_ft_decals_ptu_and_l2_seed.sql','utf8');
 assert.match(sql,/kind IN \('deployment', 'permit', 'decal', 'ptu'\)/);
 assert.match(sql,/'local_l2_support'/);assert.match(sql,/d551ff6b-f770-49e1-be95-463b0408ba40/);
});

test('CRM sidebar collapse arrow is a bare chevron aligned with the logo',()=>{
 const css=readFileSync('frontend/sidebar-experience.css','utf8');
 const block=css.slice(css.indexOf('CP-FT-UI-28: expanded-sidebar collapse arrow'));
 assert.match(block,/@layer signed-navigation/);
 assert.match(block,/top: 12px !important;/);
 assert.match(block,/border: 0 !important;/);
 assert.match(block,/background: transparent !important;/);
});
