import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TICKET_PREFIXES,manilaYear,formatTicketId,highestSequence,nextTicketId,readNextTicketId} from '../fueltrans/ticket-id39.js';

test('client prefixes match the database allocator',()=>{
 assert.deepEqual({...TICKET_PREFIXES},{UNIOIL:'UNI',ARAMCO:'ARA',REPHIL:'REP',PETRON:'PET'});
 const sql=readFileSync(new URL('../../supabase/migrations/20261123081039_cp_fueltrans_m7_ticket_number_allocator.sql',import.meta.url),'utf8');
 for(const [client,prefix] of Object.entries(TICKET_PREFIXES))assert.match(sql,new RegExp(`WHEN '${client}' THEN '${prefix}'`));
 assert.match(sql,/AT TIME ZONE 'Asia\/Manila'/);
});

test('year follows the Philippine calendar, so 2027 starts at Manila midnight',()=>{
 assert.equal(manilaYear(new Date('2026-12-31T15:59:59Z')),2026);
 assert.equal(manilaYear(new Date('2026-12-31T16:00:00Z')),2027);
});

test('first ticket of the year is 001; numbering continues past 999',()=>{
 const now=new Date('2026-12-16T03:00:00Z');
 assert.equal(nextTicketId([],'UNIOIL',now),'UNI-2026-001');
 assert.equal(nextTicketId(['UNI-2026-001','UNI-2026-007','ARA-2026-050','UNI-2025-900'],'UNIOIL',now),'UNI-2026-008');
 assert.equal(nextTicketId(['ARA-2026-050'],'ARAMCO',now),'ARA-2026-051');
 assert.equal(nextTicketId(['UNI-2026-999'],'UNIOIL',now),'UNI-2026-1000');
 assert.equal(nextTicketId(['UNI-2026-999'],'UNIOIL',new Date('2027-01-01T00:00:00+08:00')),'UNI-2027-001');
 assert.equal(formatTicketId('REPHIL',2026,3),'REP-2026-003');
 assert.equal(formatTicketId('PETRON',2026,12),'PET-2026-012');
 assert.equal(formatTicketId('OTHER',2026,1),'');
 assert.equal(highestSequence(['FTS-2026-004',' UNI-2026-004 '],'UNIOIL',2026),4);
});

test('readNextTicketId asks only for this client and year',async()=>{
 let asked;
 const id=await readNextTicketId(async(table,q)=>{asked={table,q:new URLSearchParams(q)};return [{ticket_number:'PET-2026-002'}];},'PETRON',new Date('2026-06-01T00:00:00Z'));
 assert.equal(id,'PET-2026-003');
 assert.equal(asked.table,'fueltrans_tickets');
 assert.equal(asked.q.get('ticket_number'),'like.PET-2026-*');
 assert.equal(asked.q.get('select'),'ticket_number');
});
