// CP-FT-STATIONS-02: Station Manager opens with a notice when the registry
// migration has not been applied, instead of "Unable to load this view".
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isRegistryMissing,unavailableRegistry,renderStationList} from '../fueltrans/station-manager01.js';

const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('recognises PostgREST "function not found" only',()=>{
 const pgrst=Object.assign(Error('Could not find the function public.fueltrans_station_list_v1(p_workspace_id) in the schema cache'),{status:404,code:'PGRST202'});
 assert.ok(isRegistryMissing(pgrst));
 assert.ok(isRegistryMissing({status:404,message:'Could not find the function public.x in the schema cache'}));
 assert.ok(!isRegistryMissing({status:403,message:'FuelTrans station access is not permitted for this role'}),'permission errors still surface');
 assert.ok(!isRegistryMissing(Error('Supabase request timed out.')));
});

test('unavailable registry renders the full list with a notice and no Add Station',()=>{
 const html=renderStationList(unavailableRegistry(),{view:'list',network:'all',search:'',editing:null},{h});
 assert.match(html,/The station registry isn't installed on the server yet/);
 assert.match(html,/20261205093000_cp_ft_stations_01_station_manager\.sql/);
 assert.doesNotMatch(html,/data-sm="new"|Manage Deployment Variables/);
 assert.match(html,/Stations can be added once the registry is installed/);
 assert.match(html,/id="refresh"/,'Sync retries after the migration is applied');
});

test('controller falls back only for the missing-registry error',()=>{
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.match(app,/if\(!isRegistryMissing\(error\)\)throw error;\n  registry=unavailableRegistry\(\);/);
 assert.match(readFileSync('frontend/fueltrans/supabase-client.js','utf8'),/if\(typeof data\?\.code==='string'\)e\.code=data\.code;/);
});
