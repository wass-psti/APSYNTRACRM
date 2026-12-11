import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../data.js',import.meta.url),'utf8');
const readBlock=source.match(/const BOARD_READ_RPC=new Set\(\[([\s\S]*?)\]\);/)?.[1]||'';
const mutationBlock=source.match(/const BOARD_MUTATION_RPC=new Set\(\[([\s\S]*?)\]\);/)?.[1]||'';

test('Project Leads search and detail RPCs retain signed read semantics',()=>{
 assert.ok(readBlock.includes("'project_leads_registry_v1'"));
 assert.ok(readBlock.includes("'project_leads_lead_overview_v1'"));
 assert.ok(!mutationBlock.includes("'project_leads_registry_v1'"));
 assert.ok(!mutationBlock.includes("'project_leads_lead_overview_v1'"));
});

test('Project Leads reads are eligible for the existing read retry and coalescing path',()=>{
 assert.match(source,/const knownRead=BOARD_READ_RPC\.has\(name\)/);
 assert.match(source,/retryableRead:knownRead/);
 assert.match(source,/preflightCacheEligible:knownRead/);
});
