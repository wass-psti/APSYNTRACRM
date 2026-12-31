import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FRT_FUND_SOURCE_OPTIONS,FRT_LEGACY_FUND_SOURCE_OPTIONS} from '../frt-dropdown-config.js';

test('signed register funding perspective uses exactly the canonical assigned-company mapping',()=>{
 const sql=readFileSync(new URL('../../supabase/migration-candidates/cp-frt-register-facets-02b.sql',import.meta.url),'utf8');
 const source=sql.slice(sql.indexOf('WITH source_map(value,code) AS ('),sql.indexOf(' scope AS MATERIALIZED'));
 const actual=[...source.matchAll(/\('([^']+)','([^']+)'\)/g)].map(match=>[match[1],match[2]]);
 const expected=[...FRT_FUND_SOURCE_OPTIONS,...FRT_LEGACY_FUND_SOURCE_OPTIONS]
  .filter(option=>option.sourceCompanyCode).map(option=>[option.value,option.sourceCompanyCode]);
 assert.deepEqual(actual,expected);
 assert.equal(actual.some(([value])=>value==='CASH ON HAND'||value==='CASH IN BANK'),false);
 assert.match(sql,/source_company\.id<>r\.company_id/);
 assert.match(sql,/OR r\.requestor_id=v_actor/);
 assert.doesNotMatch(sql,/frt_ic_obligations|frt_ic_settlements/);
});
