import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SOURCE_CREATE_STEPS, validateSourceTicketDraft, buildSourceTicketRecord} from '../fueltrans/ticket-create16.js';
import {renderCreateTicketForm, CLIENT_LOGOS} from '../fueltrans/create-ticket-view.js';
import {makeTicketDraft, normalizeTicketDraftState} from '../fueltrans/ticket-draft17.js';

const member={workspace_id:'11111111-1111-4111-8111-111111111111',role:'admin',enabled:true,status:'active'};
const draft={client:'UNIOIL',stationId:'UNI-001',stationName:'Airport Road',category:'Station Assistance',systemType:'POS',priority:'High',impactLevel:'Minor Degradation',title:'Terminal is offline',description:'The terminal cannot connect after restarting.',reportingChannel:'Phone Call'};

test('exactly three named stages retain reference fields and evidence, without legacy controls',()=>{
 assert.deepEqual(SOURCE_CREATE_STEPS,['Client & Location','Classification','Issue Details']);
 const markup=renderCreateTicketForm({forced:null,localInfo:{shift:'Shift A',operationalDate:'2026-12-01',nearBoundary:false}});
 assert.equal((markup.match(/data-create-stage=/g)||[]).length,3);
 for(const field of Object.keys(draft).concat(['escalationJustification','affectedTransactions','downtimeMinutes']))assert.ok(markup.includes(`name="${field}"`),field);
 // CP-FT-CREATE-33: withdrawn from the form; the payload path stays for history.
 assert.ok(!markup.includes('name="affectedTerminals"'));
 // Category is a dropdown now; System Type and Priority keep their buttons.
 assert.match(markup,/<label class="full">Category \*<select name="category" required>/);
 assert.ok(!markup.includes('data-choice-field="category"'));
 for(const f of ['systemType','priority'])assert.ok(markup.includes(`data-choice-field="${f}"`),f);
 // Stations come from Station Manager. The typed field ships hidden and
 // disabled: the picker enables it only where there is no dropdown to offer --
 // a client reporter barred from the registry, or a registry that cannot be
 // read -- and the dropdown itself never offers a manual option.
 assert.match(markup,/<input name="stationId" id="create-station-manual" data-station-manual hidden disabled/);
 assert.match(markup,/<select name="stationId"[^>]*data-station-select[^>]*required/);
 assert.match(markup,/name="stationName"[^>]*readonly/);
 assert.match(markup,/data-station-location/);
 // The submission hint is visible, not screen-reader only.
 assert.match(markup,/id="create-submit-status" class="ft-submit-hint" role="status">Complete all steps to enable submission\./);
 assert.match(markup,/id="create-submit" disabled hidden/);
 assert.doesNotMatch(markup,/<details\b|<summary\b|source-step-shortcuts|name="(?:contactName|contactPhone|errorCode|handoverFlag)"/);
 assert.equal((markup.match(/data-go-step=/g)||[]).length,3);
 assert.match(markup,/id="create-evidence-files"/);
});

test('all required fields are checked by the retained validator',()=>{
 assert.doesNotThrow(()=>validateSourceTicketDraft(draft,member));
 for(const field of Object.keys(draft).filter(field=>field!=='priority'))assert.throws(()=>validateSourceTicketDraft({...draft,[field]:''},member),field);
 for(const [field,value] of [['title','    '],['title','abcd'],['description','x'.repeat(19)],['stationId','12'],['stationName','ab'],['category','unknown'],['priority','unknown']])assert.throws(()=>validateSourceTicketDraft({...draft,[field]:value},member),field);
});

test('critical escalation and optional numeric values retain their constraints',()=>{
 assert.throws(()=>validateSourceTicketDraft({...draft,priority:'Critical'},member),/Critical/);
 assert.throws(()=>validateSourceTicketDraft({...draft,priority:'Critical',escalationJustification:'Station transactions stopped.',affectedTransactions:'0'},member));
 assert.doesNotThrow(()=>validateSourceTicketDraft({...draft,priority:'Critical',escalationJustification:'Station transactions stopped.',affectedTransactions:'1'},member));
 for(const extra of [{downtimeMinutes:'-1'},{affectedTerminals:'1.5'},{affectedTerminals:'10001'}])assert.throws(()=>validateSourceTicketDraft({...draft,...extra},member));
});

test('contact, handover, classification and operational metadata persist with server numbering intact',()=>{
 const valid=validateSourceTicketDraft({...draft,contactName:'Station Reporter',contactPhone:'09123456789',handoverFlag:true,errorCode:'POS-42',affectedTerminals:'2',downtimeMinutes:'45'},member);
 const row=buildSourceTicketRecord(valid,member,{id:'22222222-2222-4222-8222-222222222222',email:'qa@example.test'},{id:'ticket-test',now:'2026-12-01T04:00:00Z'});
 assert.equal(row.ticket_number,null);
 assert.equal(row.payload.ticketId,null);
 assert.equal(row.payload.category,draft.category);
 assert.equal(row.payload.reportingChannel,draft.reportingChannel);
 assert.equal(row.payload.handoverFlag,true);
 assert.equal(row.payload.downtimeMinutes,45);
 for(const value of ['Station Reporter','09123456789','POS-42','Affected Terminals/Lanes: 2'])assert.ok(row.payload.issueDetails.includes(value));
});

test('draft round trips preserve category and older drafts remain readable',()=>{
 const saved=makeTicketDraft(draft,'2026-12-01T04:00:00Z');
 assert.equal(normalizeTicketDraftState({revision:1,value:{draft:saved}}).draft.form.category,draft.category);
 delete saved.form.category;
 assert.equal(normalizeTicketDraftState({revision:1,value:{draft:saved}}).draft.form.category,'');
});

test('four real PNG client assets render with accessible names',async()=>{
 assert.deepEqual(Object.keys(CLIENT_LOGOS),['UNIOIL','ARAMCO','REPHIL','PETRON']);
 const markup=renderCreateTicketForm({forced:null,localInfo:{shift:'Shift A',operationalDate:'2026-12-01'}});
 for(const [client,url] of Object.entries(CLIENT_LOGOS)){
  const bytes=await readFile(new URL(url));
  assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.ok(markup.includes(`alt="${client} logo"`));
 }
 assert.doesNotMatch(markup,/source-client-symbol/);
});

test('client membership remains locked to its own logo and payload scope',()=>{
 const markup=renderCreateTicketForm({forced:'PETRON',localInfo:{shift:'Shift A',operationalDate:'2026-12-01'}});
 assert.equal((markup.match(/data-client-choice=/g)||[]).length,1);
 assert.match(markup,/data-client-choice="PETRON"[^>]*disabled/);
 assert.throws(()=>validateSourceTicketDraft(draft,{...member,role:'petron'}),/Client does not match/);
});

test('simplified form defaults to unflagged handover and no reporter metadata',()=>{
 const valid=validateSourceTicketDraft(draft,member);
 const row=buildSourceTicketRecord(valid,member,{id:'22222222-2222-4222-8222-222222222222',email:'qa@example.test'},{id:'ticket-test',now:'2026-12-01T10:00:00Z'});
 assert.equal(row.payload.handoverFlag,false);
 assert.equal(row.payload.handoverFlaggedAt,null);
 assert.equal(row.payload.issueDetails,draft.description);
});
